// Test lớp Service của F03a (plan TASK-B04): xem trước, ghi Master Data với bộ đọc Excel THẬT (workbook ảo) và
// repository, kho file, nhật ký giả. Đáp án đếm tay từ tests/support/masterDataWorkbook.ts: 2 NM, 3 NL, 4 cặp, 2 NCC.
import { createHash } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, ValidationError } from '../../src/common/errors.js';
import { hasZipSignature, requireXlsxUpload } from '../../src/common/http/xlsx-upload.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import type { MasterData } from '../../src/modules/import/domain/masterData.js';
import { LocalRawFileStorage } from '../../src/modules/import/infrastructure/local-raw-file-storage.js';
import { XlsxMasterDataFileReader } from '../../src/modules/import/infrastructure/xlsx-master-data-file-reader.js';
import { buildMasterTvps } from '../../src/modules/import/repositories/sql-master-data-import.repository.js';
import { ImportMasterDataService, toMasterDataWrite } from '../../src/modules/import/services/import-master-data.service.js';
import { MASTER_SCOPE_REQUIRED } from '../../src/modules/import/services/master-data-analysis.js';
import { PreviewMasterDataService } from '../../src/modules/import/services/preview-master-data.service.js';
import { FakeClock, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeImportBatchLookup, FakeMasterDataImportRepository, MemoryRawFileStorage } from '../support/importFakes.js';
import { masterWorkbookRows, toXlsx } from '../support/masterDataWorkbook.js';

const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
const factoryUser: SessionUser = fakeUser(4, 'thu.factory', 'FACTORY', 'x', [2]).user;
// Vai trò tự tạo phạm vi ASSIGNED nhưng được tick import.run (phân quyền động) → vẫn 403 (F7).
const assignedImporter: SessionUser = { ...factoryUser, role: 'NHAP_NM', permissions: ['import.view', 'import.run'] };

const goodFile = () => toXlsx(masterWorkbookRows());
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

function setup() {
  const reader = new XlsxMasterDataFileReader();
  const lookup = new FakeImportBatchLookup();
  const repo = new FakeMasterDataImportRepository();
  const storage = new MemoryRawFileStorage();
  const audit = new RecordingAuditWriter();
  // Ngày nạp lấy từ đồng hồ (G9): 17/10/2026 03:00 UTC → today() = 2026-10-17.
  const clock = new FakeClock(Date.UTC(2026, 9, 17, 3, 0));
  return {
    lookup,
    repo,
    storage,
    audit,
    preview: new PreviewMasterDataService(reader, lookup),
    commit: new ImportMasterDataService(reader, repo, storage, audit, clock.asAppClock()),
  };
}

describe('PreviewMasterDataService', () => {
  it('AC-03a.01: file hợp lệ → canCommit, số dòng từng sheet, không ghi gì', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, fileName: 'Master Data.xlsx', content: goodFile() });
    expect(p).toMatchObject({
      fileName: 'Master Data.xlsx',
      totalRows: 11,
      validRows: 11,
      errorRows: 0,
      sheetRows: { plants: 2, items: 3, plantItems: 4, vendors: 2 },
      errors: [],
      canCommit: true,
      alreadyImported: null,
    });
    expect(s.repo.calls).toHaveLength(0);
    expect(s.storage.saved.size).toBe(0);
  });

  it('AC-03a.06: thiếu cột Org codes → canCommit = false, thông báo nêu đúng tên cột', async () => {
    const s = setup();
    const wb = masterWorkbookRows();
    wb.Plants = wb.Plants.map((r) => r.slice(0, 4));
    const p = await s.preview.execute({ user: planner, fileName: 'm.xlsx', content: toXlsx(wb) });
    expect(p.canCommit).toBe(false);
    expect(p.validRows).toBe(0);
    expect(p.errors).toContainEqual({ sheet: 'Plants', message: 'Thiếu cột bắt buộc: Org codes' });
  });

  it('lỗi dòng: đếm số dòng lỗi khác nhau (một dòng hai lỗi tính một)', async () => {
    const s = setup();
    const wb = masterWorkbookRows();
    wb.Items[1] = ['ZZM001', 'NL thử A', 'Vitamin', 'Lạ', 'Bao 25kg', 25, 'Bao', 'RAW']; // dòng 2: Nhóm lạ + UOM sai
    wb.Plants[2] = ['ZZF2', 'Nhà máy thử 2', 'WEST', 'Aqua', 'ZZW2']; // dòng 3: Region lạ
    const p = await s.preview.execute({ user: planner, fileName: 'm.xlsx', content: toXlsx(wb) });
    expect(p.errors).toHaveLength(3);
    expect(p.errorRows).toBe(2);
    expect(p.canCommit).toBe(false);
  });

  it('file không đọc được → lỗi cấp file, không ném', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, fileName: 'm.xlsx', content: Buffer.from('PK\x03\x04rác') });
    expect(p.canCommit).toBe(false);
    expect(p.errors.length).toBeGreaterThan(0);
  });

  it('AC-03a.11: đã nạp file cùng SHA-256 → alreadyImported', async () => {
    const s = setup();
    const content = goodFile();
    s.lookup.known.set(`MASTER|${sha(content)}`, { batchId: 7, importedAt: '2026-10-16T01:00:00.000Z' });
    const p = await s.preview.execute({ user: planner, fileName: 'm.xlsx', content });
    expect(p.alreadyImported).toEqual({ batchId: 7, importedAt: '2026-10-16T01:00:00.000Z' });
    expect(p.canCommit).toBe(true);
  });

  it('F7: phạm vi ASSIGNED (kể cả có import.run) → 403', async () => {
    const s = setup();
    await expect(s.preview.execute({ user: assignedImporter, fileName: 'm.xlsx', content: goodFile() })).rejects.toThrow(ForbiddenError);
  });
});

describe('ImportMasterDataService', () => {
  it('AC-03a.02: ghi → lưu file gốc theo SHA-256, gọi repository một lần với ngày nạp, số dòng, người nạp', async () => {
    const s = setup();
    const content = goodFile();
    const r = await s.commit.execute({ user: planner, ipAddress: '10.0.0.9', fileName: 'Master Data.xlsx', content });
    // AC-SUP-12.1: lưu tạm theo SHA-256 trước SP, có BatchID thì đổi tên <BatchID>_<tên file>
    expect(s.storage.saved.has(`MASTER/${sha(content)}`)).toBe(false);
    expect([...s.storage.finalized.keys()]).toEqual([`MASTER/${r.batchId}_Master Data.xlsx`]);
    expect(s.repo.calls).toHaveLength(1);
    expect(s.repo.calls[0].batch).toEqual({
      importDate: '2026-10-17',
      fileName: 'Master Data.xlsx',
      fileChecksum: sha(content),
      totalRows: 11,
      actorUserId: 3,
      actorUsername: 'thu.planner',
      ipAddress: '10.0.0.9',
    });
    expect(r).toMatchObject({ batchId: 100, importDate: '2026-10-17', totalRows: 11 });
    expect(r.counts.factories).toEqual({ inFile: 2, inserted: 2, updated: 0, unchanged: 0, reactivated: 0, deactivated: 0 });
    expect(r.counts.factoryMaterials.inserted).toBe(4);
  });

  it('dữ liệu gửi xuống SP: Region viết hoa, SupplierType suy từ Group, không còn số dòng Excel', async () => {
    const s = setup();
    await s.commit.execute({ user: planner, ipAddress: null, fileName: 'm.xlsx', content: goodFile() });
    const data = s.repo.calls[0].data;
    expect(data.plants[1]).toEqual({ factoryCode: 'ZZF2', warehouseCode: 'ZZW2', factoryName: 'Nhà máy thử 2', region: 'NORTH', plantType: 'Aqua' });
    expect(data.vendors.map((v) => v.supplierType)).toEqual(['LOCAL', 'IMPORT']);
    expect(data.items[2].bagKg).toBeNull();
  });

  it('AC-03a.07: có lỗi dòng → 400 kèm từng lỗi (sheet · dòng · cột), không lưu file, không gọi repository, nhật ký FAILURE', async () => {
    const s = setup();
    const wb = masterWorkbookRows();
    wb['Plant Items'].push(['OU9', 'KHO_LA', 'ZZM001']); // dòng 6: mã kho không có trong Plants
    const err = await s.commit.execute({ user: planner, ipAddress: null, fileName: 'm.xlsx', content: toXlsx(wb) }).catch((e) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toContainEqual({
      field: 'Plant Items · dòng 6 · Org code',
      message: 'Mã kho "KHO_LA" không có trong sheet Plants',
    });
    expect(s.repo.calls).toHaveLength(0);
    expect(s.storage.saved.size).toBe(0);
    expect(s.audit.entries).toEqual([
      expect.objectContaining({ action: 'import.master', result: 'FAILURE', userId: 3, detail: 'File m.xlsx: 1 lỗi, không ghi gì' }),
    ]);
  });

  it('F7: phạm vi ASSIGNED → 403 trước khi đọc file; FACTORY cũng vậy', async () => {
    const s = setup();
    for (const user of [assignedImporter, factoryUser]) {
      await expect(s.commit.execute({ user, ipAddress: null, fileName: 'm.xlsx', content: goodFile() })).rejects.toThrow(MASTER_SCOPE_REQUIRED);
    }
    expect(s.repo.calls).toHaveLength(0);
  });

  it('lưu file gốc lỗi → dừng, không gọi SP', async () => {
    const s = setup();
    s.storage.failWith = new Error('đĩa đầy');
    await expect(s.commit.execute({ user: planner, ipAddress: null, fileName: 'm.xlsx', content: goodFile() })).rejects.toThrow('đĩa đầy');
    expect(s.repo.calls).toHaveLength(0);
  });

  it('SP lỗi (vd 50409) → lỗi đi thẳng ra để Exception Filter đổi mã HTTP', async () => {
    const s = setup();
    s.repo.failWith = Object.assign(new Error('Mã kho đã thuộc nhà máy khác'), { number: 50409 });
    await expect(s.commit.execute({ user: planner, ipAddress: null, fileName: 'm.xlsx', content: goodFile() })).rejects.toMatchObject({ number: 50409 });
  });

  it('"không đổi" = trong file − thêm − sửa (số đếm tính tay)', async () => {
    const s = setup();
    s.repo.importMasterData = async () => ({
      batchId: 5,
      counts: {
        factories: { inFile: 6, inserted: 1, updated: 2, reactivated: 1, deactivated: 0 },
        materials: { inFile: 26, inserted: 0, updated: 0, reactivated: 0, deactivated: 3 },
        suppliers: { inFile: 14, inserted: 0, updated: 14, reactivated: 0, deactivated: 0 },
        factoryMaterials: { inFile: 72, inserted: 2, updated: 1, reactivated: 1, deactivated: 0 },
      },
    });
    const r = await s.commit.execute({ user: planner, ipAddress: null, fileName: 'm.xlsx', content: goodFile() });
    expect([r.counts.factories.unchanged, r.counts.materials.unchanged, r.counts.suppliers.unchanged, r.counts.factoryMaterials.unchanged]).toEqual([3, 26, 0, 69]);
  });
});

describe('toMasterDataWrite (F5)', () => {
  const base = (bagKg: number | null): MasterData => ({
    plants: [],
    items: [{ sheet: 'Items', row: 2, materialCode: 'A', materialName: 'A', category: 'C', materialGroup: 'Premix', packingSpec: null, bagKg, uom: 'Kg', itemType: null }],
    plantItems: [],
    vendors: [],
  });
  it('Bao (kg) làm tròn thường về kg nguyên: 24,5 → 25; 24,49 → 24; rỗng giữ null (BR-01a)', () => {
    expect(toMasterDataWrite(base(24.5)).items[0].bagKg).toBe(25);
    expect(toMasterDataWrite(base(24.49)).items[0].bagKg).toBe(24);
    expect(toMasterDataWrite(base(null)).items[0].bagKg).toBeNull();
  });
});

describe('TVP gửi xuống SP', () => {
  it('đúng tên kiểu, thứ tự cột như CREATE TYPE, số dòng', () => {
    const t = buildMasterTvps(toMasterDataWrite({ plants: [], items: [], plantItems: [], vendors: [] }));
    const cols = (x: { columns: { name: string }[] }) => x.columns.map((c) => c.name);
    expect(t.Plants.path ?? t.Plants.name).toContain('MasterPlantList');
    expect(cols(t.Plants)).toEqual(['FactoryCode', 'WarehouseCode', 'FactoryName', 'Region', 'PlantType']);
    expect(cols(t.Items)).toEqual(['MaterialCode', 'MaterialName', 'Category', 'MaterialGroup', 'PackingSpec', 'BagKg', 'ItemType']);
    expect(cols(t.PlantItems)).toEqual(['WarehouseCode', 'MaterialCode']);
    expect(cols(t.Vendors)).toEqual(['SupplierCode', 'SupplierName', 'VendorGroup', 'Country', 'SupplierType']);
  });
});

describe('Kiểm file tải lên (F8)', () => {
  const file = (name: string, buffer: Buffer) => ({ originalname: name, size: buffer.length, buffer });
  it('chữ ký ZIP', () => {
    expect(hasZipSignature(goodFile())).toBe(true);
    expect(hasZipSignature(Buffer.from('MZ\x90\x00'))).toBe(false);
    expect(hasZipSignature(Buffer.from('PK'))).toBe(false);
  });
  it('không file, rỗng, sai đuôi, đổi đuôi → 400; đúng → trả tên và nội dung', () => {
    expect(() => requireXlsxUpload(undefined)).toThrow('Chưa chọn file');
    expect(() => requireXlsxUpload(file('a.xlsx', Buffer.alloc(0)))).toThrow('Chưa chọn file');
    expect(() => requireXlsxUpload(file('a.csv', goodFile()))).toThrow('Chỉ nhận file .xlsx');
    expect(() => requireXlsxUpload(file('virus.xlsx', Buffer.from('MZ\x90\x00 chương trình')))).toThrow('Nội dung không phải file Excel .xlsx');
    expect(requireXlsxUpload(file('Master Data.XLSX', goodFile())).fileName).toBe('Master Data.XLSX');
  });
});

describe('LocalRawFileStorage (lưu tạm trước SP, US-SUP-12)', () => {
  it('AC-SUP-12.1: ghi <thư mục>/<loại>/_tmp/<sha>.xlsx; ghi lại cùng nội dung không lỗi; checksum lạ → từ chối', async () => {
    const dir = await mkdtemp(path.join(tmpdir(), 'ptv3-raw-'));
    try {
      const storage = new LocalRawFileStorage(dir);
      const content = goodFile();
      await storage.saveTemp('MASTER', sha(content), content);
      await storage.saveTemp('MASTER', sha(content), content);
      expect(await readdir(path.join(dir, 'MASTER', '_tmp'))).toEqual([`${sha(content)}.xlsx`]);
      expect(Buffer.compare(await readFile(path.join(dir, 'MASTER', '_tmp', `${sha(content)}.xlsx`)), content)).toBe(0);
      await expect(storage.saveTemp('MASTER', '../../thoat', content)).rejects.toThrow('Checksum không hợp lệ');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
