// B3 lớp Service + domain: ErpDailySetService lấy bộ file từ cổng ERP giả rồi đi qua ĐÚNG PreviewDailySetService / ImportDailySetService
// (bộ đọc Excel thật, kho giả). Không có đường ghi tắt (AC-SUP-04.9); 403 trước mọi lời gọi ra ngoài (AC-SUP-04.14).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, FailedDependencyError, ForbiddenError, ValidationError } from '../../src/common/errors.js';
import { mapException } from '../../src/common/http/http-exception.filter.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { checkErpListing, diffChecksums, isSafeErpFileName, validateErpDate, type ErpExportEntry } from '../../src/modules/import/domain/erpExports.js';
import { XlsxImportFileReader } from '../../src/modules/import/infrastructure/xlsx-import-file-reader.js';
import { DailySetAnalyzer } from '../../src/modules/import/services/daily-set-analyzer.js';
import { ErpDailySetService } from '../../src/modules/import/services/erp-daily-set.service.js';
import { ImportDailySetService } from '../../src/modules/import/services/import-daily-set.service.js';
import { PreviewDailySetService } from '../../src/modules/import/services/preview-daily-set.service.js';
import { fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { validSetFiles } from '../support/dailySetWorkbooks.js';
import { erpFilesFromSet, FakeErp, FakeErpSources, sha256Hex } from '../support/erpFakes.js';
import { FakeImportLookup, FakeImportUnitOfWork } from '../support/importDailySetFakes.js';
import { FakeImportBatchLookup, MemoryRawFileStorage } from '../support/importFakes.js';

const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
const factoryUser: SessionUser = fakeUser(4, 'thu.factory', 'FACTORY', 'x', [2]).user;
const assignedImporter: SessionUser = { ...factoryUser, role: 'NHAP_NM', permissions: ['import.view', 'import.run'] };
const DATE = '2026-10-06'; // ngày xuất D của bộ ảo (file ghi Cut off 06h 061026), C = 05/10
const TODAY = '2026-11-17';

function setup(drop: string[] = []) {
  const lookup = new FakeImportLookup();
  const uow = new FakeImportUnitOfWork();
  const storage = new MemoryRawFileStorage();
  const audit = new RecordingAuditWriter();
  const analyzer = new DailySetAnalyzer(new XlsxImportFileReader(), lookup);
  uow.previous = {
    previousDate: '2026-10-04',
    rows: [{ factoryId: 1, materialId: 11, qty: { begin: 80, receive: 5, wipIssue: 0, transferIn: 0, transferOut: 0, adjust: 0, closed: 85 } }],
  };
  uow.receiptsBetween = [{ factoryId: 1, materialId: 11, qtyKg: 25 }];
  const erp = new FakeErp();
  erp.byDate.set(DATE, erpFilesFromSet(validSetFiles(), drop));
  const preview = new PreviewDailySetService(analyzer, new FakeImportBatchLookup(), lookup);
  const importer = new ImportDailySetService(analyzer, lookup, uow, storage, audit);
  const sources = new FakeErpSources([erp]);
  const service = new ErpDailySetService(sources, { today: () => TODAY } as never, preview, importer);
  return { erp, sources, uow, storage, audit, service, lookup };
}

/** checksums như giao diện lấy từ `erp.files` của bản xem trước. */
const checksumsOf = (p: { erp: { files: { type: string; sha256: string }[] } }) => Object.fromEntries(p.erp.files.map((f) => [f.type, f.sha256]));

describe('AC-SUP-04.8: xem trước từ ERP đi qua luồng xem trước hiện có', () => {
  it('AC-SUP-04.8: đủ 5 loại → canCommit, C = D−1 (BR-15e), kèm danh sách file ERP với sha256', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(true);
    expect(p.snapshotDate).toBe('2026-10-05');
    expect(p.setErrors).toEqual([]);
    expect(p.files).toHaveLength(5);
    expect(p.erp.date).toBe(DATE);
    expect(p.erp.files.map((f) => f.type)).toEqual(['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER']);
    expect(p.erp.files[0].sha256).toBe(sha256Hex(validSetFiles()[0].content));
    expect(s.uow.runs).toBe(0); // xem trước không ghi
    expect(s.erp.calls).toEqual([`list ${DATE}`, ...['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER'].map((t) => `download ${DATE} ${t}`)]);
  });

  it('AC-SUP-04.8: loại lạ ERP trả thêm bị bỏ qua, không tải', async () => {
    const s = setup();
    s.erp.editListing = (l) => [...l, { type: 'FORECAST', fileName: 'x.xlsx', size: 1, sha256: 'b'.repeat(64) }];
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(true);
    expect(s.erp.calls.some((c) => c.includes('FORECAST'))).toBe(false);
  });
});

describe('AC-SUP-04.13: thiếu loại, ngày sai', () => {
  it('AC-SUP-04.13: ERP chỉ có 4 loại → xem trước báo thiếu file (BR-17), canCommit = false, không phải lỗi HTTP', async () => {
    const s = setup(['PO_RECEIPT']);
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(false);
    expect(p.setErrors.some((e) => e.message.includes('Thiếu file PO receipt'))).toBe(true);
  });

  it('AC-SUP-04.13: ngày không có bộ file nào → thiếu cả 5, không ghi', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: '2026-10-07' });
    expect(p.canCommit).toBe(false);
    expect(p.setErrors.length).toBeGreaterThan(0);
  });

  it('AC-SUP-04.13: ghi khi thiếu loại → 400 như nạp file tải lên, không ghi, chưa tạo lần nạp nào', async () => {
    const s = setup(['MOVEMENT']);
    const p = await s.service.preview({ user: planner, date: DATE });
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) })).rejects.toBeInstanceOf(ValidationError);
    expect(s.uow.committed.length).toBe(0);
    expect(s.storage.saved.size).toBe(0);
    expect(s.audit.entries.map((e) => [e.result, e.detail?.startsWith('[nguồn ERP_API:default]')])).toEqual([['FAILURE', true]]); // lần bị từ chối cũng ghi, kèm nguồn
  });

  it('AC-SUP-04.13: ngày tương lai, sai dạng, không có trong lịch → 400 và chưa gọi ERP', async () => {
    const s = setup();
    for (const date of ['2026-11-18', '17/11/2026', '2026-02-30', '2026-11-17&type=x', '', null, 20261117, undefined]) {
      await expect(s.service.preview({ user: planner, date }), String(date)).rejects.toBeInstanceOf(ValidationError);
    }
    expect(s.erp.calls).toEqual([]);
  });
});

describe('AC-SUP-04.9: ghi từ ERP đi qua đúng ImportDailySetService', () => {
  it('AC-SUP-04.9: xem trước rồi ghi với checksums → ghi một transaction, lưu file gốc theo tên ERP, nhật ký ghi nguồn ERP_API', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: DATE });
    const r = await s.service.import({ user: planner, ipAddress: '192.0.2.9', date: DATE, confirmBackfill: false, checksums: checksumsOf(p) });
    expect(r.snapshotDate).toBe('2026-10-05');
    expect(r.batches).toHaveLength(5);
    expect(s.uow.runs).toBe(1); // MỘT transaction (AC-SUP-04.1)
    expect(s.storage.saved.size).toBe(0); // file tạm đã đổi tên theo BatchID (US-SUP-12)
    expect(s.storage.finalized.size).toBe(5);
    expect([...s.storage.finalized.keys()].some((k) => k.endsWith('_On Hand (Cut off 06h 061026).xlsx'))).toBe(true); // tên file do ERP trả
    // Nhật ký thành công được ghi TRONG transaction (tx.writeAudit): ghi nguồn, không ghi khóa hay nội dung file.
    const audit = s.uow.committed.find((o) => o.op === 'writeAudit')?.args as { action: string; detail: string; ipAddress: string | null };
    expect(audit.action).toBe('import.daily-set');
    expect(audit.detail).toContain('[nguồn ERP_API:default]');
    expect(audit.ipAddress).toBe('192.0.2.9');
  });

  it('AC-SUP-04.9: bộ file lấy từ ERP đã bị đổi so với bản xem trước → 409, KHÔNG ghi gì (Q-094)', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: DATE });
    // ERP đổi file On Hand giữa hai lần gọi
    const changed = validSetFiles({ onHand: (rows) => rows });
    changed[0] = { fileName: changed[0].fileName, content: new Uint8Array([...changed[0].content, 0]) };
    s.erp.byDate.set(DATE, erpFilesFromSet(changed));
    const err = await s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as Error).message).toContain('ON_HAND');
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
  });

  it('AC-SUP-04.9: thiếu checksums, sai dạng, thừa khóa lạ → 400, không ghi', async () => {
    const s = setup();
    for (const checksums of [undefined, null, [], 'x', { ON_HAND: 'khong-phai-sha' }, { LA: 'a'.repeat(64) }]) {
      await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums }), JSON.stringify(checksums)).rejects.toBeInstanceOf(ValidationError);
    }
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.9: nạp bù (BR-38) vẫn cần confirmBackfill = true, thiếu → 409 như nạp file', async () => {
    const s = setup();
    s.lookup.latest = { ONHAND: '2026-10-20' }; // ngày chốt mới nhất đã có lớn hơn C = 05/10
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.backfill).not.toBeNull();
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) })).rejects.toBeInstanceOf(ConflictError);
    expect(s.uow.runs).toBe(0);
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: true, checksums: checksumsOf(p) })).resolves.toBeDefined();
  });

  it('AC-SUP-04.9: không có đường ghi tắt: service chỉ gọi importer.execute, không biết repository hay SQL', () => {
    const svc = readFileSync(path.resolve(__dirname, '../../src/modules/import/services/erp-daily-set.service.ts'), 'utf8');
    expect(svc).toContain('this.importer.execute(');
    expect(svc).toContain('this.previewer.execute(');
    expect(svc).not.toMatch(/IMPORT_UNIT_OF_WORK|ImportUnitOfWork|RAW_FILE_STORAGE|ProcedureService|EXEC\s+dbo/);
  });
});

describe('AC-SUP-04.14: quyền và phạm vi, chưa gọi ERP khi bị chặn', () => {
  it('AC-SUP-04.14: FACTORY hoặc vai trò phạm vi ASSIGNED có import.run → 403, không có lời gọi nào ra ERP', async () => {
    const s = setup();
    for (const user of [factoryUser, assignedImporter]) {
      await expect(s.service.status(user)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(s.service.preview({ user, date: DATE })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(s.service.import({ user, ipAddress: null, date: DATE, confirmBackfill: false, checksums: {} })).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(s.erp.calls).toEqual([]);
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.14: chưa cấu hình ERP → status báo chưa cấu hình (không gọi); xem trước, ghi → 424 ERP_NOT_CONFIGURED', async () => {
    const s = setup();
    s.erp.configured = false;
    expect(await s.service.status(planner)).toEqual({ configured: false, defaultSourceId: null, sources: [] });
    await expect(s.service.preview({ user: planner, date: DATE })).rejects.toBeInstanceOf(FailedDependencyError);
    expect(s.erp.calls).toEqual([]);
  });

  it('AC-SUP-04.11: status chỉ trả host:cổng, không có khóa hay đường dẫn', async () => {
    const s = setup();
    const st = await s.service.status(planner);
    expect(st).toEqual({ configured: true, defaultSourceId: 'default', sources: [{ id: 'default', label: 'ERP', host: 'erp.test:4100', reachable: true }] });
    s.erp.reachable = false;
    expect((await s.service.status(planner)).sources[0].reachable).toBe(false);
  });
});

describe('AC-SUP-04.12: danh sách ERP bất thường (domain)', () => {
  const e = (over: Partial<ErpExportEntry> = {}): ErpExportEntry => ({ type: 'ON_HAND', fileName: 'On Hand (Cut off 06h 061026).xlsx', size: 10, sha256: 'a'.repeat(64), ...over });

  it('AC-SUP-04.12: lặp loại, tên file có đường dẫn hoặc không phải .xlsx, sha256 sai dạng → có lỗi; service trả 502', async () => {
    expect(checkErpListing([e(), e()]).problems).toHaveLength(1);
    for (const fileName of ['../../x.xlsx', 'a/b.xlsx', 'a\\b.xlsx', 'a.xls', 'a\u0000.xlsx', '', 'x'.repeat(200) + '.xlsx']) {
      expect(isSafeErpFileName(fileName), fileName).toBe(false);
      expect(checkErpListing([e({ fileName })]).problems, fileName).toHaveLength(1);
    }
    expect(checkErpListing([e({ sha256: 'xyz' })]).problems).toHaveLength(1);
    expect(checkErpListing([e({ size: -1 })]).problems).toHaveLength(1);
    expect(checkErpListing([e({ type: 'LA' })])).toEqual({ byType: new Map(), problems: [] }); // loại lạ: bỏ qua, không lỗi
    const s = setup();
    s.erp.editListing = (l) => [...l, l[0]];
    await expect(s.service.preview({ user: planner, date: DATE })).rejects.toBeInstanceOf(FailedDependencyError);
    expect(s.erp.calls).toEqual([`list ${DATE}`]); // lỗi danh sách thì không tải file nào
  });

  it('AC-SUP-04.12: lỗi tải file (413, 502, 504) đi thẳng ra, không ghi gì', async () => {
    const s = setup();
    s.erp.failDownload = new FailedDependencyError('File từ ERP bị hỏng (mã SHA-256 không khớp)', 'ERP_BAD_RESPONSE');
    await expect(s.service.preview({ user: planner, date: DATE })).rejects.toBeInstanceOf(FailedDependencyError);
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.12: 424 (mã chi tiết ổn định, không 5xx) ánh xạ đúng mã HTTP, thông báo chung, không kèm chi tiết nội bộ', () => {
    const cases: [Error, number, string][] = [
      [new FailedDependencyError('ERP trả lỗi', 'ERP_BAD_RESPONSE'), 424, 'ERP_BAD_RESPONSE'],
      [new FailedDependencyError('Chưa cấu hình kết nối ERP', 'ERP_NOT_CONFIGURED'), 424, 'ERP_NOT_CONFIGURED'],
    ];
    for (const [err, status, code] of cases) {
      const m = mapException(err);
      expect(m.status).toBe(status);
      expect(m.body.error.code).toBe(code);
      expect(m.body.error.message).toBe(err.message);
    }
  });

  it('AC-SUP-04.8: validateErpDate nhận ngày hôm nay và ngày quá khứ đúng lịch; diffChecksums so đúng hai chiều', () => {
    expect(validateErpDate('2026-11-17', TODAY)).toBe('2026-11-17');
    expect(validateErpDate('2024-02-29', TODAY)).toBe('2024-02-29');
    expect(() => validateErpDate('2026-11-18', TODAY)).toThrow(ValidationError);
    const a = 'a'.repeat(64);
    const b = 'b'.repeat(64);
    expect(diffChecksums({ ON_HAND: a }, new Map([['ON_HAND', a]]))).toEqual([]);
    expect(diffChecksums({ ON_HAND: a }, new Map([['ON_HAND', b]]))).toEqual(['ON_HAND']);
    expect(diffChecksums({ ON_HAND: a }, new Map([['ON_HAND', a], ['MOVEMENT', b]]))).toEqual(['MOVEMENT']);
    expect(diffChecksums({ ON_HAND: a, MOVEMENT: b }, new Map([['ON_HAND', a]]))).toEqual(['MOVEMENT']);
  });
});

describe('AC-SUP-04.10: client không gửi được URL', () => {
  it('AC-SUP-04.10: DTO của B3 chỉ có date, confirmBackfill, checksums; controller không nhận URL, host, path', () => {
    const dto = readFileSync(path.resolve(__dirname, '../../src/modules/import/dto/erp-import.dto.ts'), 'utf8');
    const props = [...dto.matchAll(/^ {2}(\w+)[!?]?:/gm)].map((m) => m[1]);
    expect(props.filter((p) => ['date', 'sourceId', 'confirmBackfill', 'checksums', 'id', 'label', 'configured', 'defaultSourceId', 'sources', 'reachable', 'host'].includes(p)).length).toBe(props.length);
    const code = dto.replace(/description:[^\n]*|\/\/[^\n]*/g, ''); // bỏ chú thích, mô tả
    expect(code).not.toMatch(/url|uri|endpoint|host:|path/i);
    const ctl = readFileSync(path.resolve(__dirname, '../../src/modules/import/controllers/erp-import.controller.ts'), 'utf8');
    expect(ctl).not.toMatch(/@Query\(|@Param\(|@Headers\(/);
  });

  it('AC-SUP-04.11: khóa ERP_API_KEY chỉ xuất hiện ở cấu hình và header gửi đi, không ở service, controller, DTO, giao diện', () => {
    const root = path.resolve(__dirname, '../../..');
    const read = (p: string) => readFileSync(path.join(root, p), 'utf8');
    for (const f of [
      'server/src/modules/import/services/erp-daily-set.service.ts',
      'server/src/modules/import/controllers/erp-import.controller.ts',
      'server/src/modules/import/dto/erp-import.dto.ts',
      'client/src/imports/DailySetTab.tsx',
    ]) {
      expect(read(f), f).not.toMatch(/ERP_API_KEY|apiKey|X-API-Key/);
    }
    const client = read('server/src/modules/import/infrastructure/erp-export-client.ts');
    expect(client).not.toMatch(/console\.|Logger|logger/); // client HTTP không ghi log
    expect(client).toContain("redirect: 'manual'");
    expect(client).toContain('AbortSignal.timeout');
  });
});

describe('AC-SUP-04.27, .28, .29: chi tiết kết nối chỉ cho người có system-config.edit', () => {
  const admin: SessionUser = { ...planner, userId: 1, username: 'thu.admin', role: 'ADMIN', permissions: [...planner.permissions, 'system-config.edit'] };

  it('AC-SUP-04.27: PLANNER (có import.run, thiếu system-config.edit) → phản hồi KHÔNG có trường connection (không phải rỗng), xem trước và ghi', async () => {
    const s = setup();
    expect(planner.permissions).not.toContain('system-config.edit');
    const p = await s.service.preview({ user: planner, date: DATE });
    expect('connection' in p).toBe(false);
    const r = await s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) });
    expect('connection' in r).toBe(false);
  });

  it('AC-SUP-04.28: người có system-config.edit → connection có sourceId, nhãn, địa chỉ gốc, 6 lời gọi (1 liệt kê + 5 tải) theo thứ tự; ghi cũng có', async () => {
    const s = setup();
    const p = await s.service.preview({ user: admin, date: DATE });
    expect(p.connection).toMatchObject({ sourceId: 'default', label: 'ERP', baseUrl: 'http://erp.test:4100' });
    expect(p.connection!.calls).toHaveLength(6);
    expect(p.connection!.calls[0].path).toBe(`/api/erp/v1/exports?date=${DATE}`);
    expect(p.connection!.calls.slice(1).map((c) => c.path.split('type=')[1])).toEqual(['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER']);
    expect(p.connection!.calls.slice(1).every((c) => /^[0-9a-f]{64}$/.test(c.sha256 ?? ''))).toBe(true);
    const r = await s.service.import({ user: admin, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) });
    expect(r.connection?.calls).toHaveLength(6);
    expect(r.batches).toHaveLength(5); // kết quả nạp không đổi so với người không có quyền
  });

  it('AC-SUP-04.29: status không bao giờ chứa URL đầy đủ, kể cả với người có system-config.edit', async () => {
    const s = setup();
    for (const user of [planner, admin]) {
      const st = JSON.stringify(await s.service.status(user));
      expect(st).not.toMatch(/http:|https:|\/api\//);
    }
  });
});

describe('AC-SUP-04.25, .26, .30: chọn nguồn bằng sourceId', () => {
  /** Thêm nguồn thứ hai "ERP mất kết nối (demo)" có dữ liệu riêng để biết lời gọi đi đâu. */
  function withSecond() {
    const s = setup();
    const other = new FakeErp();
    other.id = 'erp-offline';
    other.label = 'ERP mất kết nối (demo)';
    other.host = 'erp-offline.invalid:4100';
    other.byDate.set(DATE, erpFilesFromSet());
    s.sources.list.push(other);
    return { ...s, other };
  }
  const admin: SessionUser = { ...planner, userId: 1, username: 'thu.admin', role: 'ADMIN', permissions: [...planner.permissions, 'system-config.edit'] };

  it('AC-SUP-04.25: bỏ sourceId → nguồn mặc định (nguồn đầu); nguồn thứ hai không bị gọi', async () => {
    const s = withSecond();
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.erp).toMatchObject({ sourceId: 'default', label: 'ERP', host: 'erp.test:4100' });
    expect(s.erp.calls.length).toBeGreaterThan(0);
    expect(s.other.calls).toEqual([]);
  });

  it('AC-SUP-04.25: sourceId thuộc danh sách → gọi đúng nguồn đó; erp và connection nêu nguồn; chỉ host trong erp, URL đầy đủ chỉ trong connection', async () => {
    const s = withSecond();
    const p = await s.service.preview({ user: admin, date: DATE, sourceId: 'erp-offline' });
    expect(s.erp.calls).toEqual([]);
    expect(s.other.calls.length).toBe(6);
    expect(p.erp).toMatchObject({ sourceId: 'erp-offline', label: 'ERP mất kết nối (demo)', host: 'erp-offline.invalid:4100' });
    expect(p.connection).toMatchObject({ sourceId: 'erp-offline', baseUrl: 'http://erp-offline.invalid:4100' });
    const noPerm = await s.service.preview({ user: planner, date: DATE, sourceId: 'erp-offline' });
    expect(JSON.stringify(noPerm)).not.toMatch(/http:\/\//); // người không có quyền: không URL đầy đủ ở bất kỳ trường nào
  });

  it('AC-SUP-04.25: sourceId lạ, sai kiểu, kiểu đường dẫn/URL → 400 TRƯỚC mọi lời gọi ra ngoài (cả hai nguồn không bị gọi)', async () => {
    const s = withSecond();
    for (const sourceId of ['khong-co', '', 'DEFAULT', 'http://evil.test', '../x', 'default ', 123, {}, [], true]) {
      await expect(s.service.preview({ user: planner, date: DATE, sourceId }), JSON.stringify(sourceId)).rejects.toBeInstanceOf(ValidationError);
      await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, sourceId, confirmBackfill: false, checksums: {} }), JSON.stringify(sourceId)).rejects.toBeInstanceOf(ValidationError);
    }
    expect(s.erp.calls).toEqual([]);
    expect(s.other.calls).toEqual([]);
  });

  it('AC-SUP-04.25: không có nguồn nào cấu hình → xem trước, ghi → 424 ERP_NOT_CONFIGURED, chưa gọi ra ngoài', async () => {
    const s = withSecond();
    s.erp.configured = false;
    s.other.configured = false;
    await expect(s.service.preview({ user: planner, date: DATE, sourceId: 'erp-offline' })).rejects.toBeInstanceOf(FailedDependencyError);
    expect(await s.service.status(planner)).toEqual({ configured: false, defaultSourceId: null, sources: [] });
  });

  it('AC-SUP-04.25: ghi dùng nguồn đã chọn; checksums của nguồn này; lệch giữa hai nguồn → 409', async () => {
    const s = withSecond();
    const p = await s.service.preview({ user: planner, date: DATE, sourceId: 'erp-offline' });
    const changed = validSetFiles();
    changed[0] = { fileName: changed[0].fileName, content: new Uint8Array([...changed[0].content, 0]) };
    s.erp.byDate.set(DATE, erpFilesFromSet(changed)); // nguồn mặc định có dữ liệu khác
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) })).rejects.toBeInstanceOf(ConflictError); // ghi ở nguồn mặc định
    expect(s.uow.runs).toBe(0);
    const r = await s.service.import({ user: planner, ipAddress: null, date: DATE, sourceId: 'erp-offline', confirmBackfill: false, checksums: checksumsOf(p) });
    expect(r.batches).toHaveLength(5);
    expect(s.erp.calls.filter((c) => c.startsWith('download')).length).toBe(5); // chỉ lần ghi bị 409 ở nguồn mặc định
  });

  it('AC-SUP-04.25: nguồn lỗi (502) → xem trước báo lỗi chung, không ghi gì; status liệt kê từng nguồn kèm reachable', async () => {
    const s = withSecond();
    s.other.failDownload = new FailedDependencyError('Không kết nối được ERP', 'ERP_UNREACHABLE');
    s.other.reachable = false;
    await expect(s.service.preview({ user: planner, date: DATE, sourceId: 'erp-offline' })).rejects.toBeInstanceOf(FailedDependencyError);
    expect(s.uow.runs).toBe(0);
    const st = await s.service.status(planner);
    expect(st.defaultSourceId).toBe('default');
    expect(st.sources.map((x) => [x.id, x.label, x.host, x.reachable])).toEqual([
      ['default', 'ERP', 'erp.test:4100', true],
      ['erp-offline', 'ERP mất kết nối (demo)', 'erp-offline.invalid:4100', false],
    ]);
    expect(JSON.stringify(st)).not.toMatch(/http:|\/api\//);
  });

  it('AC-SUP-04.30: nhật ký ghi sourceId (thành công trong transaction và FAILURE), không ghi URL, khóa', async () => {
    const s = withSecond();
    const p = await s.service.preview({ user: planner, date: DATE, sourceId: 'erp-offline' });
    await s.service.import({ user: planner, ipAddress: null, date: DATE, sourceId: 'erp-offline', confirmBackfill: false, checksums: checksumsOf(p) });
    const ok = s.uow.committed.find((o) => o.op === 'writeAudit')?.args as { detail: string };
    expect(ok.detail).toContain('[nguồn ERP_API:erp-offline]');
    expect(ok.detail).not.toMatch(/http|erp-offline\.invalid|sha|byte/i);
    const t = withSecond();
    t.other.byDate.set(DATE, erpFilesFromSet(undefined, ['MOVEMENT']));
    const tp = await t.service.preview({ user: planner, date: DATE, sourceId: 'erp-offline' });
    await expect(t.service.import({ user: planner, ipAddress: null, date: DATE, sourceId: 'erp-offline', confirmBackfill: false, checksums: checksumsOf(tp) })).rejects.toBeInstanceOf(ValidationError);
    expect(t.audit.entries.map((e) => [e.result, e.detail?.startsWith('[nguồn ERP_API:erp-offline]')])).toEqual([['FAILURE', true]]);
  });
});
