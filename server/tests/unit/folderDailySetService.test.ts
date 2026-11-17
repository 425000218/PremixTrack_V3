// B2 lớp Service: FolderDailySetService đọc bộ file từ cổng thư mục giả rồi đi qua ĐÚNG PreviewDailySetService / ImportDailySetService
// (bộ đọc Excel thật, kho giả). Không đường ghi tắt (AC-SUP-04.17); 403 trước mọi lần đọc đĩa (AC-SUP-04.21).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/common/errors.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { XlsxImportFileReader } from '../../src/modules/import/infrastructure/xlsx-import-file-reader.js';
import { DailySetAnalyzer } from '../../src/modules/import/services/daily-set-analyzer.js';
import { FolderDailySetService } from '../../src/modules/import/services/folder-daily-set.service.js';
import { ImportDailySetService } from '../../src/modules/import/services/import-daily-set.service.js';
import { PreviewDailySetService } from '../../src/modules/import/services/preview-daily-set.service.js';
import { fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { validSetFiles } from '../support/dailySetWorkbooks.js';
import { FakeFolder, folderFilesFromSet } from '../support/erpFakes.js';
import { FakeImportLookup, FakeImportUnitOfWork } from '../support/importDailySetFakes.js';
import { FakeImportBatchLookup, MemoryRawFileStorage } from '../support/importFakes.js';

const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
const factoryUser: SessionUser = fakeUser(4, 'thu.factory', 'FACTORY', 'x', [2]).user;
const assignedImporter: SessionUser = { ...factoryUser, role: 'NHAP_NM', permissions: ['import.view', 'import.run'] };
const DATE = '2026-10-06';
const TODAY = '2026-11-17';

function setup(drop: Parameters<typeof folderFilesFromSet>[1] = []) {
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
  const folder = new FakeFolder();
  folder.set(DATE, folderFilesFromSet(validSetFiles(), drop));
  const service = new FolderDailySetService(
    folder,
    { today: () => TODAY } as never,
    new PreviewDailySetService(analyzer, new FakeImportBatchLookup(), lookup),
    new ImportDailySetService(analyzer, lookup, uow, storage, audit),
  );
  return { folder, uow, storage, audit, service, lookup };
}
const checksumsOf = (p: { folder: { files: { type: string; sha256: string }[] } }) => Object.fromEntries(p.folder.files.map((f) => [f.type, f.sha256]));

describe('AC-SUP-04.16: xem trước từ thư mục đi qua luồng xem trước hiện có', () => {
  it('AC-SUP-04.16: đủ 5 loại → canCommit, C = D−1 (BR-15e), kèm folder.files có sha256, không ghi', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(true);
    expect(p.snapshotDate).toBe('2026-10-05');
    expect(p.files).toHaveLength(5);
    expect(p.folder.date).toBe(DATE);
    expect(p.folder.files.map((f) => f.type)).toEqual(['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER']);
    expect(p.folder.ignored).toEqual([]);
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
  });

  it('AC-SUP-04.16: file bị bỏ qua được báo trong folder.ignored, không chặn xem trước', async () => {
    const s = setup();
    s.folder.set(DATE, folderFilesFromSet(), [{ name: 'ghi-chu.txt', reason: 'notXlsx' }]);
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(true);
    expect(p.folder.ignored).toEqual([{ name: 'ghi-chu.txt', reason: 'notXlsx' }]);
  });

  it('AC-SUP-04.16: danh sách ngày trả đúng từ cổng', async () => {
    const s = setup();
    expect(await s.service.dates(planner)).toEqual([{ date: DATE, folder: '061026', fileCount: 5 }]);
  });
});

describe('AC-SUP-04.20: thiếu loại, thiếu thư mục, ngày sai', () => {
  it('AC-SUP-04.20: thiếu một loại → 200, canCommit = false, nêu loại thiếu (BR-17)', async () => {
    const s = setup(['POR']);
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(false);
    expect(p.setErrors.some((e) => e.message.includes('Thiếu file PO receipt'))).toBe(true);
  });

  it('AC-SUP-04.20: ngày chưa có thư mục → 404 (xem trước và ghi); ngày sai dạng, tương lai → 400, chưa đọc đĩa', async () => {
    const s = setup();
    await expect(s.service.preview({ user: planner, date: '2026-10-07' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(s.service.import({ user: planner, ipAddress: null, date: '2026-10-07', confirmBackfill: false, checksums: {} })).rejects.toBeInstanceOf(NotFoundError);
    s.folder.calls.length = 0;
    for (const date of ['2026-11-18', '06/10/2026', '2026-02-30', '2026-10-06/../..', '', null, 20261006, undefined, '061026']) {
      await expect(s.service.preview({ user: planner, date }), String(date)).rejects.toBeInstanceOf(ValidationError);
    }
    expect(s.folder.calls).toEqual([]);
  });

  it('AC-SUP-04.20: ghi khi thiếu loại → 400 như nạp file tải lên, không ghi, nhật ký FAILURE ghi nguồn FOLDER', async () => {
    const s = setup(['MOVEMENT']);
    const p = await s.service.preview({ user: planner, date: DATE });
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) })).rejects.toBeInstanceOf(ValidationError);
    expect(s.uow.committed.length).toBe(0);
    expect(s.storage.saved.size).toBe(0);
    expect(s.audit.entries.map((e) => [e.result, e.detail?.startsWith('[nguồn FOLDER]')])).toEqual([['FAILURE', true]]);
  });
});

describe('AC-SUP-04.17: ghi từ thư mục đi qua đúng ImportDailySetService', () => {
  it('AC-SUP-04.17: xem trước rồi ghi → một transaction, lưu file gốc theo tên file thư mục, nhật ký nguồn FOLDER', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: DATE });
    const r = await s.service.import({ user: planner, ipAddress: '192.0.2.9', date: DATE, confirmBackfill: false, checksums: checksumsOf(p) });
    expect(r.snapshotDate).toBe('2026-10-05');
    expect(r.batches).toHaveLength(5);
    expect(s.uow.runs).toBe(1);
    expect(s.storage.saved.size).toBe(0);
    expect([...s.storage.finalized.keys()].some((k) => k.endsWith('_On Hand (Cut off 06h 061026).xlsx'))).toBe(true);
    const audit = s.uow.committed.find((o) => o.op === 'writeAudit')?.args as { detail: string; ipAddress: string };
    expect(audit.detail).toContain('[nguồn FOLDER]');
    expect(audit.ipAddress).toBe('192.0.2.9');
  });

  it('AC-SUP-04.17: file trong thư mục bị đổi giữa xem trước và ghi → 409, KHÔNG ghi gì', async () => {
    const s = setup();
    const p = await s.service.preview({ user: planner, date: DATE });
    const changed = validSetFiles();
    changed[0] = { fileName: changed[0].fileName, content: new Uint8Array([...changed[0].content, 0]) };
    s.folder.set(DATE, folderFilesFromSet(changed));
    const err = (await s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) }).catch((e: unknown) => e)) as Error;
    expect(err).toBeInstanceOf(ConflictError);
    expect(err.message).toContain('thư mục');
    expect(err.message).toContain('ONHAND');
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
  });

  it('AC-SUP-04.17: thiếu checksums, sai dạng, khóa lạ (kể cả khóa của ERP) → 400, không ghi', async () => {
    const s = setup();
    for (const checksums of [undefined, null, [], 'x', { ONHAND: 'khong-phai-sha' }, { ON_HAND: 'a'.repeat(64) }, { LA: 'a'.repeat(64) }]) {
      await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums }), JSON.stringify(checksums)).rejects.toBeInstanceOf(ValidationError);
    }
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.17: nạp bù (BR-38) vẫn cần confirmBackfill = true, thiếu → 409', async () => {
    const s = setup();
    s.lookup.latest = { ONHAND: '2026-10-20' };
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.backfill).not.toBeNull();
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) })).rejects.toBeInstanceOf(ConflictError);
    expect(s.uow.runs).toBe(0);
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: true, checksums: checksumsOf(p) })).resolves.toBeDefined();
  });

  it('AC-SUP-04.17: hai file cùng loại trong thư mục → xem trước báo lỗi bộ, ghi bị từ chối (không chọn ngầm file nào)', async () => {
    const s = setup();
    const files = folderFilesFromSet();
    s.folder.set(DATE, [...files, { ...files[0], fileName: 'On Hand (Cut off 06h 061026) - Copy.xlsx' }]);
    const p = await s.service.preview({ user: planner, date: DATE });
    expect(p.canCommit).toBe(false);
    expect(p.setErrors.some((e) => e.message.includes('On Hand'))).toBe(true);
    await expect(s.service.import({ user: planner, ipAddress: null, date: DATE, confirmBackfill: false, checksums: checksumsOf(p) })).rejects.toBeInstanceOf(ValidationError);
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.17: không có đường ghi tắt: service chỉ gọi importer.execute và previewer.execute, không biết repository, kho file, SQL, đường dẫn đĩa', () => {
    const svc = readFileSync(path.resolve(__dirname, '../../src/modules/import/services/folder-daily-set.service.ts'), 'utf8');
    expect(svc).toContain('this.importer.execute(');
    expect(svc).toContain('this.previewer.execute(');
    expect(svc).not.toMatch(/IMPORT_UNIT_OF_WORK|ImportUnitOfWork|RAW_FILE_STORAGE|ProcedureService|EXEC\s+dbo|from 'node:fs|node:path/);
    const erp = readFileSync(path.resolve(__dirname, '../../src/modules/import/services/erp-daily-set.service.ts'), 'utf8');
    expect(erp).toContain("from './daily-set-source.js'"); // B3 và B2 dùng chung phần so checksum
    expect(svc).toContain("from './daily-set-source.js'");
  });
});

describe('AC-SUP-04.21: quyền, phạm vi, không lộ đường dẫn', () => {
  it('AC-SUP-04.21: FACTORY hoặc vai trò phạm vi ASSIGNED có import.run → 403 ở cả 3 hàm, cổng thư mục chưa bị gọi', async () => {
    const s = setup();
    for (const user of [factoryUser, assignedImporter]) {
      await expect(s.service.dates(user)).rejects.toBeInstanceOf(ForbiddenError);
      await expect(s.service.preview({ user, date: DATE })).rejects.toBeInstanceOf(ForbiddenError);
      await expect(s.service.import({ user, ipAddress: null, date: DATE, confirmBackfill: false, checksums: {} })).rejects.toBeInstanceOf(ForbiddenError);
    }
    expect(s.folder.calls).toEqual([]);
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.21: DTO chỉ có date, confirmBackfill, checksums (+ khung nhìn ngày); controller không nhận @Query, @Param, @Headers', () => {
    const dto = readFileSync(path.resolve(__dirname, '../../src/modules/import/dto/folder-import.dto.ts'), 'utf8');
    const props = [...dto.matchAll(/^ {2}(\w+)[!?]?:/gm)].map((m) => m[1]);
    expect(props.every((p) => ['date', 'confirmBackfill', 'checksums', 'folder', 'fileCount'].includes(p))).toBe(true);
    const code = dto.replace(/description:[^\n]*|\/\/[^\n]*|example: '[^']*'/g, '');
    expect(code).not.toMatch(/\bpath\b|dir\b|directory/i);
    const ctl = readFileSync(path.resolve(__dirname, '../../src/modules/import/controllers/folder-import.controller.ts'), 'utf8');
    expect(ctl).not.toMatch(/@Query\(|@Param\(|@Headers\(/);
  });

  it('AC-SUP-04.21: hạ tầng không có đường ghi: không gọi hàm ghi, xóa, đổi tên của fs', () => {
    const infra = readFileSync(path.resolve(__dirname, '../../src/modules/import/infrastructure/local-daily-folder.ts'), 'utf8');
    expect(infra).not.toMatch(/writeFile|appendFile|unlink|rm\(|rmdir|rename|mkdir|copyFile|truncate|createWriteStream|chmod|utimes/);
  });
});
