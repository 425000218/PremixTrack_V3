// Test lớp Service của F03b — Forecast (US-SUP-03) và lịch sử nạp (US-SUP-08). Bộ đọc Excel THẬT (workbook ảo),
// lookup, đơn vị giao dịch, kho file, nhật ký, repository lịch sử giả. Đáp án tính tay: ô 1.234,56 → 1235 kg (làm tròn thường).
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError, ValidationError } from '../../src/common/errors.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { XlsxImportFileReader } from '../../src/modules/import/infrastructure/xlsx-import-file-reader.js';
import { ForecastAnalyzer } from '../../src/modules/import/services/forecast-analyzer.js';
import { ImportForecastService, PreviewForecastService } from '../../src/modules/import/services/import-forecast.service.js';
import { GetImportBatchService, ListImportBatchesService } from '../../src/modules/import/services/import-history.services.js';
import { fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FORECAST_FILE_NAME, forecastRows, toXlsx, zzReference } from '../support/dailySetWorkbooks.js';
import { batchRow, FakeImportHistory, FakeImportLookup, FakeImportUnitOfWork } from '../support/importDailySetFakes.js';
import { FakeImportBatchLookup, MemoryRawFileStorage } from '../support/importFakes.js';
import { FakeForecastVersionRepository } from '../support/forecastVersionFakes.js';

const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
const assignedImporter: SessionUser = { ...fakeUser(4, 'thu.factory', 'FACTORY', 'x', [2]).user, role: 'NHAP_NM', permissions: ['import.view', 'import.run'] };

function setup() {
  const lookup = new FakeImportLookup();
  const uow = new FakeImportUnitOfWork();
  const storage = new MemoryRawFileStorage();
  const audit = new RecordingAuditWriter();
  const batches = new FakeImportBatchLookup();
  const analyzer = new ForecastAnalyzer(new XlsxImportFileReader(), lookup);
  const versions = new FakeForecastVersionRepository();
  return {
    versions,
    lookup,
    uow,
    storage,
    audit,
    batches,
    preview: new PreviewForecastService(analyzer, batches, versions),
    commit: new ImportForecastService(analyzer, uow, storage, audit),
  };
}

const file = (rows = forecastRows(), fileName = FORECAST_FILE_NAME) => ({ fileName, content: new Uint8Array(toXlsx(rows)) });

describe('PreviewForecastService', () => {
  it('AC-SUP-03.1: file hợp lệ → version = ngày lập, tuần 41, tháng nhu cầu mặc định = tháng chứa ngày lập (BR-15b)', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, file: file() });
    expect(p).toMatchObject({
      batchType: 'FORECAST',
      snapshotDate: '2026-10-09',
      periodMonth: '2026-10-01',
      week: 41,
      totalRows: 2,
      validRows: 2,
      errorRows: 0,
      canCommit: true,
      alreadyImported: null,
    });
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-03.1: người nạp đổi tháng nhu cầu (file gửi cuối tháng là nhu cầu tháng sau)', async () => {
    const s = setup();
    expect((await s.preview.execute({ user: planner, file: file(), periodMonth: '2026-11' })).periodMonth).toBe('2026-11-01');
  });

  it('AC-SUP-03.4: xem trước nêu nhà máy trong file và số dòng hiện có sẽ bị thay của từng nhà máy (0 khi chưa có), sắp theo mã', async () => {
    const s = setup();
    const at = (factoryId: number, pairCount: number) => ({ ...s.versions.versions[0], periodMonth: '2026-10-01', versionDate: '2026-10-09', factoryId, pairCount });
    s.versions.versions = [at(1, 7)]; // chỉ ZZF1 đã có dòng ở version 09/10; ZZF2 chưa có
    const p = await s.preview.execute({ user: planner, file: file() });
    expect(p.factories).toEqual([
      { factoryId: 1, factoryCode: 'ZZF1', replacedRows: 7 },
      { factoryId: 2, factoryCode: 'ZZF2', replacedRows: 0 },
    ]);
  });

  it('AC-SUP-03.4: file còn lỗi hoặc không đọc được ngày lập → factories rỗng, không bịa số và không gọi SP', async () => {
    const s = setup();
    let calls = 0;
    s.versions.previewReplace = async () => (calls++, []);
    expect((await s.preview.execute({ user: planner, file: file(forecastRows({ factoryTitle: 'ZZX Nhà máy lạ' })) })).factories).toEqual([]);
    expect((await s.preview.execute({ user: planner, file: file(forecastRows(), 'RM usage.xlsx') })).factories).toEqual([]);
    expect(calls).toBe(0);
  });

  it('tháng nhu cầu sai định dạng → lỗi cấp file, không ghi', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, file: file(), periodMonth: '2026-13' });
    expect(p.canCommit).toBe(false);
    expect(p.errors).toEqual([{ sheet: '(tháng nhu cầu)', message: 'Tháng "2026-13" không hợp lệ, dạng YYYY-MM' }]);
  });

  it('tên file không có tuần và ngày lập → lỗi cấp file', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, file: file(forecastRows(), 'RM usage.xlsx') });
    expect(p.canCommit).toBe(false);
    expect(p.errors[0]).toMatchObject({ sheet: '(tên file)' });
    expect(p.snapshotDate).toBeNull();
  });

  it('AC-SUP-03.2: nhà máy không có trong Master → lỗi, nêu cột nhà máy (BR-21)', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, file: file(forecastRows({ factoryTitle: 'ZZX Nhà máy lạ' })) });
    expect(p.canCommit).toBe(false);
    expect(p.errors).toEqual([{ sheet: 'RM Usage', column: 'ZZX Nhà máy lạ', message: 'Mã nhà máy "ZZX" không có trong danh mục' }]);
    expect(p.validRows).toBe(0);
  });

  it('AC-SUP-03.2: nguyên liệu không có trong Master → lỗi dòng nêu dòng vi phạm', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, file: file(forecastRows({ materialCode: '9999999' })) });
    expect(p.canCommit).toBe(false);
    expect(p.errorRows).toBe(1);
    expect(p.errors.map((e) => [e.row, e.column, e.message])).toEqual([
      [6, 'ZZF1 Nhà máy thử 1', 'Mã NL "9999999" không có trong danh mục'],
      [6, 'ZZF2 Nhà máy thử 2', 'Mã NL "9999999" không có trong danh mục'],
    ]);
  });

  it('F7: vai trò phạm vi ASSIGNED → 403', async () => {
    const s = setup();
    await expect(s.preview.execute({ user: assignedImporter, file: file() })).rejects.toThrow(
      new ForbiddenError('Nạp Forecast cần vai trò có phạm vi tất cả nhà máy'),
    );
  });
});

describe('ImportForecastService', () => {
  const input = (f = file(), periodMonth?: string, user = planner) => ({ user, ipAddress: '192.0.2.8', file: f, periodMonth });

  it('AC-SUP-03.1: ghi một version trong một transaction; ô 1.234,56 → 1235 kg, ô rỗng không tạo dòng', async () => {
    const s = setup();
    const r = await s.commit.execute(input());
    expect(r).toEqual({ batchId: 500, periodMonth: '2026-10-01', versionDate: '2026-10-09', week: 41, replacedRows: 0, insertedRows: 2, warnings: 0 });
    expect(s.uow.runs).toBe(1);
    expect(s.uow.opsOf('createBatch')[0].args).toMatchObject({
      batchType: 'FORECAST',
      snapshotDate: '2026-10-09',
      periodMonth: '2026-10-01',
      cutoffDate: null,
      totalRows: 2,
      validRows: 2,
      notes: 'Tuần 41',
      importedBy: 3,
    });
    expect(s.uow.opsOf('writeForecast')[0].args).toEqual({
      week: 41,
      rows: [
        { factoryId: 1, materialId: 14, qtyKg: 1235 },
        { factoryId: 2, materialId: 14, qtyKg: 2000 },
      ],
    });
    expect(s.uow.opsOf('writeAudit')[0].args).toMatchObject({ action: 'import.forecast', result: 'SUCCESS', entityKey: '500' });
    // AC-SUP-12.1: lưu tạm theo SHA-256 rồi đổi tên theo BatchID sau commit
    expect(s.storage.saved.size).toBe(0);
    expect([...s.storage.finalized.keys()]).toEqual([expect.stringMatching(/^FORECAST\/500_.+\.xlsx$/)]);
  });

  it('AC-SUP-03.1: nạp lại cùng version → SP thay (kết quả báo số dòng cũ bị thay), tháng đổi được', async () => {
    const s = setup();
    s.uow.replaced = 2;
    const r = await s.commit.execute(input(file(), '2026-11'));
    expect(r).toMatchObject({ periodMonth: '2026-11-01', replacedRows: 2, insertedRows: 2 });
    expect(s.uow.opsOf('createBatch')[0].args).toMatchObject({ periodMonth: '2026-11-01' });
  });

  it('AC-SUP-03.2: file có mã lạ → 400, không ghi, nhật ký FAILURE', async () => {
    const s = setup();
    const err = await s.commit.execute(input(file(forecastRows({ materialCode: '9999999' })))).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toHaveLength(2);
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
    expect(s.audit.entries[0]).toMatchObject({ action: 'import.forecast', result: 'FAILURE' });
  });

  it('BR-21a: cặp ngoài Plant Items → cảnh báo PAIR_NOT_IN_MASTER, vẫn nạp', async () => {
    const s = setup();
    s.lookup.reference = zzReference();
    s.lookup.reference.data.plantItemPairs.delete('2|14');
    const r = await s.commit.execute(input());
    expect(r.warnings).toBe(1);
    const issues = s.uow.opsOf('writeQualityIssues')[0].args as { ruleCode: string; severity: string; detail: string }[];
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleCode: 'PAIR_NOT_IN_MASTER', severity: 'WARNING' });
    expect(issues[0].detail).toContain('Cặp ZZF2–2300138 không có trong Plant Items');
  });

  it('lỗi giữa chừng → hoàn tác (không còn lần nạp Forecast)', async () => {
    const s = setup();
    s.uow.failAt = 'writeForecast';
    await expect(s.commit.execute(input())).rejects.toThrow();
    expect(s.uow.committed).toEqual([]);
    expect(s.uow.rolledBack).toBe(1);
  });

  it('F7: vai trò phạm vi ASSIGNED → 403', async () => {
    const s = setup();
    await expect(s.commit.execute(input(file(), undefined, assignedImporter))).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('Lịch sử nạp (US-SUP-08)', () => {
  const page = (q: Parameters<typeof toPageRequest>[0] = {}) => toPageRequest(q);

  it('AC-SUP-08.1: mặc định lần nạp mới nhất trước, trang 20; truyền lọc loại file, khoảng ngày chốt, người nạp, tìm', async () => {
    const h = new FakeImportHistory();
    h.batches = [batchRow({ batchId: 2 }), batchRow({ batchId: 1 })];
    const r = await new ListImportBatchesService(h).execute({
      page: page({ search: ' on hand ' }),
      batchType: 'ONHAND',
      snapshotFrom: '2026-10-01',
      snapshotTo: '2026-10-31',
      importedBy: 'thu.planner',
    });
    expect(h.lastBatchFilter).toEqual({
      search: 'on hand',
      batchType: 'ONHAND',
      snapshotFrom: '2026-10-01',
      snapshotTo: '2026-10-31',
      importedBy: 'thu.planner',
      sort: 'importedAt',
      order: 'desc',
      offset: 0,
      limit: 20,
    });
    expect(r.items.map((b) => b.batchId)).toEqual([2, 1]);
    expect(r.meta).toEqual({ page: 1, pageSize: 20, totalItems: 2, totalPages: 1 });
  });

  it('AC-SUP-08.1: phân trang Tất cả / 50 / 20 / 10 và sắp xếp theo cột chọn', async () => {
    const h = new FakeImportHistory();
    h.batches = Array.from({ length: 25 }, (_, i) => batchRow({ batchId: i + 1 }));
    const svc = new ListImportBatchesService(h);
    expect((await svc.execute({ page: page({ pageSize: '10', page: 3, sort: 'fileName', order: 'asc' }) })).items.map((b) => b.batchId)).toEqual([21, 22, 23, 24, 25]);
    expect(h.lastBatchFilter).toMatchObject({ sort: 'fileName', order: 'asc', offset: 20, limit: 10 });
    const all = await svc.execute({ page: page({ pageSize: 'all' }) });
    expect(all.items).toHaveLength(25);
    expect(all.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 25, totalPages: 1 });
    expect((await svc.execute({ page: page({ pageSize: '50' }) })).meta.pageSize).toBe(50);
  });

  it('AC-SUP-08.2: chi tiết một lần nạp kèm từng cảnh báo, phân trang cảnh báo', async () => {
    const h = new FakeImportHistory();
    h.batches = [batchRow({ batchId: 9, batchType: 'MOVEMENT', issueCount: 2 })];
    h.issues.set(9, [
      { issueId: 1, ruleCode: 'MOV_BALANCE', severity: 'WARNING', factoryId: 1, factoryCode: 'ZZF1', materialId: 11, materialCode: 'ZZM001', materialName: 'NL thử A', detail: 'lệch 10 kg' },
      { issueId: 2, ruleCode: 'CLOSED_EQ_SOH', severity: 'WARNING', factoryId: null, factoryCode: null, materialId: null, materialCode: null, materialName: null, detail: null },
    ]);
    const r = await new GetImportBatchService(h).execute({ batchId: 9, page: page({ pageSize: '10' }), ruleCode: 'MOV_BALANCE' });
    expect(h.lastIssueFilter).toMatchObject({ ruleCode: 'MOV_BALANCE', sort: 'issueId', order: 'asc', offset: 0, limit: 10 });
    expect(r.detail.batch.batchId).toBe(9);
    expect(r.detail.issues).toHaveLength(2);
    expect(r.meta.totalItems).toBe(2);
  });

  it('AC-SUP-08.2: không có lần nạp với số này → 404', async () => {
    const h = new FakeImportHistory();
    await expect(new GetImportBatchService(h).execute({ batchId: 404, page: page() })).rejects.toBeInstanceOf(NotFoundError);
  });
});
