// Test lớp Service của F03b — bộ 5 file ngày chốt (US-SUP-04): xem trước, ghi, nạp bù, hoàn tác. Bộ đọc Excel THẬT
// (workbook ảo, tests/support/dailySetWorkbooks.ts), lookup, đơn vị giao dịch, kho file, nhật ký giả.
// Đáp án tính tay ở đầu tests/support/dailySetWorkbooks.ts (C = 05/10/2026: 4 dòng SOH, 4 dòng Movement, 2 PO, 1 POR, 1 TO).
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, ValidationError } from '../../src/common/errors.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { XlsxImportFileReader } from '../../src/modules/import/infrastructure/xlsx-import-file-reader.js';
import { DailySetAnalyzer } from '../../src/modules/import/services/daily-set-analyzer.js';
import { ImportDailySetService } from '../../src/modules/import/services/import-daily-set.service.js';
import { PreviewDailySetService } from '../../src/modules/import/services/preview-daily-set.service.js';
import { fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { poPendingRows, SET_FILE_NAMES, validSetFiles, zzReference } from '../support/dailySetWorkbooks.js';
import { FakeImportLookup, FakeImportUnitOfWork } from '../support/importDailySetFakes.js';
import { FakeImportBatchLookup, MemoryRawFileStorage } from '../support/importFakes.js';

const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
const factoryUser: SessionUser = fakeUser(4, 'thu.factory', 'FACTORY', 'x', [2]).user;
// Vai trò tự tạo phạm vi ASSIGNED nhưng được tick import.run (phân quyền động) → vẫn 403 (F7).
const assignedImporter: SessionUser = { ...factoryUser, role: 'NHAP_NM', permissions: ['import.view', 'import.run'] };

function setup() {
  const lookup = new FakeImportLookup();
  const uow = new FakeImportUnitOfWork();
  const storage = new MemoryRawFileStorage();
  const audit = new RecordingAuditWriter();
  const batches = new FakeImportBatchLookup();
  const analyzer = new DailySetAnalyzer(new XlsxImportFileReader(), lookup);
  // Ngày chốt liền trước 04/10 có Receive (1,11) = 5 → Receive của C (30) − 5 = 25 = POR 25: mọi kiểm chéo khớp.
  uow.previous = {
    previousDate: '2026-10-04',
    rows: [{ factoryId: 1, materialId: 11, qty: { begin: 80, receive: 5, wipIssue: 0, transferIn: 0, transferOut: 0, adjust: 0, closed: 85 } }],
  };
  uow.receiptsBetween = [{ factoryId: 1, materialId: 11, qtyKg: 25 }];
  return {
    lookup,
    uow,
    storage,
    audit,
    batches,
    preview: new PreviewDailySetService(analyzer, batches, lookup),
    commit: new ImportDailySetService(analyzer, lookup, uow, storage, audit),
  };
}

const importInput = (files = validSetFiles(), confirmBackfill = false, user = planner) => ({ user, ipAddress: '192.0.2.8', files, confirmBackfill });

describe('PreviewDailySetService', () => {
  it('AC-SUP-04.1: bộ 5 file hợp lệ → canCommit, ngày chốt C = D−1, số dòng từng file, không ghi gì', async () => {
    const s = setup();
    const p = await s.preview.execute({ user: planner, files: validSetFiles() });
    expect(p.setErrors).toEqual([]);
    expect(p.canCommit).toBe(true);
    expect(p.snapshotDate).toBe('2026-10-05'); // BR-15e: file ghi cut-off 06/10
    expect(p.backfill).toBeNull();
    expect(p.files.map((f) => [f.batchType, f.totalRows, f.validRows, f.skippedRows, f.errorRows, f.canCommit])).toEqual([
      ['ONHAND', 5, 4, 1, 0, true], // 4 dòng RAW ghi, 1 dòng TRANSIT bỏ qua (BR-15c)
      ['MOVEMENT', 4, 4, 0, 0, true],
      ['PO_PENDING', 2, 2, 0, 0, true],
      ['POR', 1, 1, 0, 0, true],
      ['TRANSFER', 1, 1, 0, 0, true],
    ]);
    expect(p.files[0]).toMatchObject({ snapshotDate: '2026-10-05', cutoffDate: '2026-10-06' });
    expect(p.files[3]).toMatchObject({ snapshotDate: '2026-10-05', cutoffDate: null }); // POR: ngày chốt = đến ngày
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
  });

  it('AC-SUP-04.2: chỉ 4 file (thiếu PO receipt) → từ chối, nêu file thiếu (BR-17)', async () => {
    const s = setup();
    const files = validSetFiles().filter((f) => f.fileName !== SET_FILE_NAMES.poReceipt);
    const p = await s.preview.execute({ user: planner, files });
    expect(p.setErrors).toEqual([{ message: 'Thiếu file PO receipt' }]);
    expect(p.canCommit).toBe(false);
    expect(p.files).toHaveLength(4);
  });

  it('AC-SUP-04.2: file lạ và file trùng loại được nêu trong lỗi cấp bộ', async () => {
    const s = setup();
    const extra = { fileName: 'Bao cao tuan.xlsx', content: validSetFiles()[0].content };
    const dup = { fileName: 'On Hand (Cut off 06h 071026) (2).xlsx', content: validSetFiles()[0].content };
    const p = await s.preview.execute({ user: planner, files: [...validSetFiles(), extra, dup] });
    expect(p.canCommit).toBe(false);
    expect(p.setErrors.map((e) => e.message)).toEqual(
      expect.arrayContaining([expect.stringContaining('"Bao cao tuan.xlsx" không thuộc loại nào'), expect.stringContaining('Có 2 file On Hand')]),
    );
  });

  it('AC-SUP-04.2: ngày chốt các file lệch nhau → lỗi cấp bộ kèm ngày từng loại', async () => {
    const s = setup();
    const files = validSetFiles().map((f) =>
      f.fileName === SET_FILE_NAMES.movement ? { ...f, fileName: 'Inventory Movement Report 081026.xlsx' } : f,
    );
    const p = await s.preview.execute({ user: planner, files });
    expect(p.canCommit).toBe(false);
    expect(p.setErrors[0].message).toContain('không cùng ngày chốt');
    expect(p.setErrors[0].message).toContain('On Hand: 2026-10-05');
    expect(p.setErrors[0].message).toContain('Inventory Movement Report: 2026-10-07');
  });

  it('BR-21: mã NL lạ trong PO Pending → lỗi dòng nêu file, dòng, cột; canCommit false', async () => {
    const s = setup();
    const files = validSetFiles({
      poPending: (wb) => {
        wb['FINISH PENDING'][1][6] = 'ZZ_LA';
        return wb;
      },
    });
    const p = await s.preview.execute({ user: planner, files });
    const po = p.files.find((f) => f.batchType === 'PO_PENDING')!;
    expect(po.canCommit).toBe(false);
    expect(po.validRows).toBe(0); // cả file bị từ chối
    expect(po.errorRows).toBe(1);
    expect(po.errors).toEqual([{ sheet: 'FINISH PENDING', row: 2, column: 'Item number', message: 'Mã NL "ZZ_LA" không có trong danh mục' }]);
    expect(p.canCommit).toBe(false);
  });

  it('BR-22: thiếu cột bắt buộc → lỗi liệt kê đúng tên cột thiếu', async () => {
    const s = setup();
    const files = validSetFiles({
      movement: (wb) => {
        wb.INV46[1] = wb.INV46[1].map((c) => (String(c).trim() === 'Wip Issue Qty' ? 'Wip' : c));
        return wb;
      },
    });
    const p = await s.preview.execute({ user: planner, files });
    const mv = p.files.find((f) => f.batchType === 'MOVEMENT')!;
    expect(mv.errors).toEqual([{ sheet: 'INV46', message: 'Thiếu cột bắt buộc: Wip Issue Qty' }]);
    expect(p.canCommit).toBe(false);
  });

  it('AC-SUP-04.3: ngày chốt cũ hơn ngày mới nhất đã có → báo nạp bù kèm hai ngày (BR-38)', async () => {
    const s = setup();
    s.lookup.latest = { ONHAND: '2026-10-08', MOVEMENT: '2026-10-07', PO_PENDING: '2026-10-08' };
    const p = await s.preview.execute({ user: planner, files: validSetFiles() });
    expect(p.backfill).toEqual({ latestSnapshotDate: '2026-10-08', snapshotDate: '2026-10-05' });
    expect(p.canCommit).toBe(true); // vẫn cho nạp, nhưng ghi phải xác nhận
  });

  it('AC-SUP-04.3: nạp lại ĐÚNG ngày mới nhất không phải nạp bù (BR-38)', async () => {
    const s = setup();
    s.lookup.latest = { ONHAND: '2026-10-05', POR: '2026-10-05' };
    expect((await s.preview.execute({ user: planner, files: validSetFiles() })).backfill).toBeNull();
  });

  it('F10: file đã nạp trước đó có cùng nội dung → alreadyImported (chỉ báo)', async () => {
    const s = setup();
    const files = validSetFiles();
    const reader = new XlsxImportFileReader();
    s.batches.known.set(`ONHAND|${reader.readOnHand(files[0].content).checksum}`, { batchId: 7, importedAt: '2026-10-06T01:00:00.000Z' });
    const p = await s.preview.execute({ user: planner, files });
    expect(p.files[0].alreadyImported).toEqual({ batchId: 7, importedAt: '2026-10-06T01:00:00.000Z' });
    expect(p.files[1].alreadyImported).toBeNull();
  });

  it('F7: vai trò phạm vi ASSIGNED có import.run → 403 kèm lý do phạm vi', async () => {
    const s = setup();
    await expect(s.preview.execute({ user: assignedImporter, files: validSetFiles() })).rejects.toThrow(
      new ForbiddenError('Nạp bộ file ngày chốt cần vai trò có phạm vi tất cả nhà máy'),
    );
  });
});

describe('ImportDailySetService', () => {
  it('AC-SUP-04.1: bộ hợp lệ → MỘT transaction, mỗi file một lần nạp theo thứ tự ghi, lưu file gốc, nhật ký', async () => {
    const s = setup();
    const r = await s.commit.execute(importInput());
    expect(s.uow.runs).toBe(1);
    expect(s.uow.rolledBack).toBe(0);
    const batches = s.uow.opsOf('createBatch').map((o) => o.args as { batchType: string; snapshotDate: string; cutoffDate: string | null; validRows: number });
    expect(batches.map((b) => [b.batchType, b.snapshotDate, b.cutoffDate, b.validRows])).toEqual([
      ['ONHAND', '2026-10-05', '2026-10-06', 4],
      ['MOVEMENT', '2026-10-05', '2026-10-06', 4],
      ['PO_PENDING', '2026-10-05', '2026-10-06', 2],
      ['POR', '2026-10-05', null, 1],
      ['TRANSFER', '2026-10-05', null, 1],
    ]);
    expect(r.snapshotDate).toBe('2026-10-05');
    expect(r.backfill).toBe(false);
    expect(r.batches.map((b) => [b.batchType, b.batchId, b.insertedRows])).toEqual([
      ['ONHAND', 500, 4],
      ['MOVEMENT', 501, 4],
      ['PO_PENDING', 502, 2],
      ['POR', 503, 1],
      ['TRANSFER', 504, 1],
    ]);
    // AC-SUP-12.1: file gốc lưu tạm theo loại + SHA-256, commit xong đổi tên <loại>/<BatchID>_<tên file> (mỗi file một BatchID)
    expect(s.storage.saved.size).toBe(0);
    expect([...s.storage.finalized.keys()].sort()).toEqual(
      [
        `MOVEMENT/501_${SET_FILE_NAMES.movement}`,
        `ONHAND/500_${SET_FILE_NAMES.onHand}`,
        `POR/503_${SET_FILE_NAMES.poReceipt}`,
        `PO_PENDING/502_${SET_FILE_NAMES.poPending}`,
        `TRANSFER/504_${SET_FILE_NAMES.transfer}`,
      ].sort(),
    );
    // nhật ký SUCCESS nằm TRONG transaction (cùng commit với dữ liệu)
    expect(s.uow.opsOf('writeAudit')[0].args).toMatchObject({ action: 'import.daily-set', result: 'SUCCESS', entityKey: '2026-10-05', userId: 3 });
    expect(s.audit.entries).toEqual([]); // FAILURE chỉ ghi ngoài transaction khi từ chối
  });

  it('AC-SUP-04.1: dữ liệu ghi đúng đáp án tính tay (làm tròn kg, bỏ TRANSIT, NCC mới)', async () => {
    const s = setup();
    await s.commit.execute(importInput());
    expect(s.uow.opsOf('writeOnHand')[0].args).toEqual([
      { factoryId: 1, materialId: 11, sohKg: 100 },
      { factoryId: 1, materialId: 13, sohKg: 500 }, // 500,4 → 500 (BR-01a)
      { factoryId: 2, materialId: 11, sohKg: 50 },
      { factoryId: 2, materialId: 12, sohKg: 40 },
    ]);
    const po = s.uow.opsOf('writePoPending')[0].args as { rows: { poNumber: string; docType: string; remainingQtyKg: number; deliveryDate: string }[]; newSuppliers: { supplierCode: string; supplierType: string }[] };
    expect(po.rows.map((r) => [r.poNumber, r.docType, r.remainingQtyKg, r.deliveryDate])).toEqual([
      ['ZZ/PO/001', 'PO', 50, '2026-10-05'],
      ['ZZ/PAG/002', 'PAG', 1000, '2026-10-05'], // BR-19b: PAG ghi cùng PO, nguyên cột Deliver remainder (BR-19)
    ]);
    expect(po.newSuppliers).toEqual([{ supplierCode: 'ZZV99', supplierName: 'NCC thử mới', vendorGroup: 'LOC_RM', supplierType: 'LOCAL' }]);
    expect(s.uow.opsOf('writePoReceipt')[0].args).toMatchObject({ range: { fromDate: '2026-10-05', toDate: '2026-10-05' } });
    expect(s.uow.opsOf('writeTransfer')[0].args).toEqual([
      {
        transferNumber: 'ZZTO001',
        materialId: 11,
        fromFactoryId: 1,
        toFactoryId: 2,
        status: 'Shipped',
        shippedDate: '2026-10-05',
        receivedDate: null,
        qty: { transfer: 40, shipped: 40, received: 0, posted: 0, scrapped: 0 },
      },
    ]);
  });

  it('AC-03.08 (BR-15d): bộ nhất quán → 0 cảnh báo kiểm chéo, kiểm chéo đọc số ngày chốt liền trước trong transaction', async () => {
    const s = setup();
    const r = await s.commit.execute(importInput());
    expect(r.quality).toEqual({
      warnings: 0,
      byRule: { MOV_BALANCE: 0, CLOSED_EQ_SOH: 0, POR_EQ_RECEIVE: 0, TRANSIT_EQ_TO: 0, BAG_MULTIPLE: 0 },
      skipped: [],
    });
    expect(r.pairWarnings).toBe(0);
    expect(s.uow.opsOf('getPreviousMovement')[0].args).toEqual({ snapshotDate: '2026-10-05' });
    expect(s.uow.opsOf('getReceiptsBetween')[0].args).toEqual({ fromDate: '2026-10-05', toDate: '2026-10-05' });
  });

  it('AC-T12.02: không tách được số Receive của ngày (không có ngày chốt trước, C không phải ngày 1) → bỏ POR_EQ_RECEIVE', async () => {
    const s = setup();
    s.uow.previous = { previousDate: null, rows: [] };
    const r = await s.commit.execute(importInput());
    expect(r.quality.skipped).toEqual(['POR_EQ_RECEIVE']);
    expect(s.uow.opsOf('getReceiptsBetween')).toHaveLength(0);
  });

  it('BR-15d: kiểm chéo lệch chỉ GHI CẢNH BÁO mức WARNING (Q-004 phương án a), không chặn nạp', async () => {
    const s = setup();
    const files = validSetFiles({
      movement: (wb) => {
        wb.INV46[2][10] = 90; // Closed (1,11) = 90 ≠ 100 (cân đối) và ≠ SOH 100
        return wb;
      },
    });
    const r = await s.commit.execute(importInput(files));
    expect(r.quality.warnings).toBe(2);
    expect(r.quality.byRule).toMatchObject({ MOV_BALANCE: 1, CLOSED_EQ_SOH: 1 });
    const movementBatch = r.batches.find((b) => b.batchType === 'MOVEMENT')!.batchId;
    const written = s.uow.opsOf('writeQualityIssues').filter((o) => o.batchId === movementBatch).flatMap((o) => o.args as { ruleCode: string; severity: string; factoryId: number; materialId: number }[]);
    expect(written.map((w) => [w.ruleCode, w.severity, w.factoryId, w.materialId])).toEqual([
      ['MOV_BALANCE', 'WARNING', 1, 11],
      ['CLOSED_EQ_SOH', 'WARNING', 1, 11],
    ]);
    expect(s.uow.committed.length).toBeGreaterThan(0); // vẫn ghi
  });

  it('BR-15d: số PO không phải bội số bao → cảnh báo BAG_MULTIPLE gắn vào lần nạp PO Pending', async () => {
    const s = setup();
    const files = validSetFiles({
      poPending: (wb) => {
        wb['FINISH PENDING'][1][8] = 60; // ZZM001 bao 25 kg: 60 % 25 = 10
        return wb;
      },
    });
    const r = await s.commit.execute(importInput(files));
    expect(r.quality.byRule.BAG_MULTIPLE).toBe(1);
    const poBatch = r.batches.find((b) => b.batchType === 'PO_PENDING')!.batchId;
    const issue = s.uow.opsOf('writeQualityIssues').find((o) => o.batchId === poBatch && (o.args as unknown[]).length > 0)!;
    expect((issue.args as { detail: string }[])[0].detail).toBe('PO ZZ/PO/001: 60 kg không phải bội số bao 25 kg');
  });

  it('BR-21a: cặp có trong Master nhưng ngoài Plant Items → cảnh báo PAIR_NOT_IN_MASTER, vẫn nạp', async () => {
    const s = setup();
    s.lookup.reference = zzReference();
    s.lookup.reference.data.plantItemPairs.delete('2|12'); // (ZZW2, ZZM002) không còn trong Plant Items
    const r = await s.commit.execute(importInput());
    expect(r.pairWarnings).toBe(2); // một ở On Hand, một ở Movement
    const warn = s.uow.opsOf('writeQualityIssues').flatMap((o) => o.args as { ruleCode: string; severity: string; detail: string }[]).filter((i) => i.ruleCode === 'PAIR_NOT_IN_MASTER');
    expect(warn.map((w) => w.severity)).toEqual(['WARNING', 'WARNING']);
    expect(warn[0].detail).toContain('SOH dòng 6');
    expect(warn[0].detail).toContain('Cặp ZZW2–ZZM002 không có trong Plant Items (vẫn nạp)');
  });

  it('AC-SUP-04.2: ghi chỉ 4 file → 400 nêu file thiếu, không ghi gì, nhật ký FAILURE', async () => {
    const s = setup();
    const files = validSetFiles().slice(0, 4); // thiếu TO
    const err = await s.commit.execute(importInput(files)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toEqual([{ field: '(bộ file)', message: 'Thiếu file TransferOrderInquiry (TO)' }]);
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
    expect(s.audit.entries).toHaveLength(1);
    expect(s.audit.entries[0]).toMatchObject({ action: 'import.daily-set', result: 'FAILURE', userId: 3 });
  });

  it('BR-22a: có lỗi dòng ở một file → từ chối cả bộ, mỗi lỗi kèm tên file, sheet, dòng, cột', async () => {
    const s = setup();
    const files = validSetFiles({
      onHand: (wb) => {
        wb.SOH[2][4] = -5; // SOH âm (Q-005)
        return wb;
      },
    });
    const err = await s.commit.execute(importInput(files)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details).toEqual([
      { field: `${SET_FILE_NAMES.onHand} · SOH · dòng 3 · SOH`, message: 'SOH âm (-5) không được nạp' },
    ]);
    expect(s.uow.runs).toBe(0);
  });

  it('AC-SUP-04.3: nạp bù thiếu confirmBackfill → 409, không ghi gì (BR-38); có xác nhận → ghi, ghi chú Nạp bù', async () => {
    const s = setup();
    s.lookup.latest = { ONHAND: '2026-10-08', MOVEMENT: '2026-10-08', PO_PENDING: '2026-10-08', POR: '2026-10-08', TRANSFER: '2026-10-08' };
    const err = await s.commit.execute(importInput()).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ConflictError);
    expect((err as ConflictError).message).toContain('05/10/2026');
    expect((err as ConflictError).message).toContain('08/10/2026');
    expect(s.uow.runs).toBe(0);
    expect(s.storage.saved.size).toBe(0);
    expect(s.audit.entries[0]).toMatchObject({ result: 'FAILURE' });

    const ok = await s.commit.execute(importInput(validSetFiles(), true));
    expect(ok.backfill).toBe(true);
    const notes = s.uow.opsOf('createBatch').map((o) => (o.args as { notes: string | null }).notes);
    expect(notes.every((n) => n?.includes('Nạp bù (mới nhất 08/10/2026)'))).toBe(true);
  });

  it('AC-SUP-04.1: lỗi giữa chừng (SP PO receipt lỗi) → hoàn tác toàn bộ, không còn lần nạp nào', async () => {
    const s = setup();
    s.uow.failAt = 'writePoReceipt';
    await expect(s.commit.execute(importInput())).rejects.toThrow('writePoReceipt lỗi giữa chừng');
    expect(s.uow.rolledBack).toBe(1);
    expect(s.uow.committed).toEqual([]); // 3 lần nạp đã tạo trước đó cũng mất
  });

  it('AC-SUP-04.4: nạp lại cùng ngày chốt → kết quả báo số dòng cũ bị thay (SP xóa rồi chèn, không nhân đôi)', async () => {
    const s = setup();
    s.uow.replaced = 4;
    const r = await s.commit.execute(importInput());
    expect(r.batches.filter((b) => b.batchType !== 'TRANSFER').map((b) => b.replacedRows)).toEqual([4, 4, 4, 4]);
  });

  it('F7: vai trò phạm vi ASSIGNED → 403, chưa đọc file', async () => {
    const s = setup();
    await expect(s.commit.execute(importInput(validSetFiles(), false, assignedImporter))).rejects.toBeInstanceOf(ForbiddenError);
    expect(s.lookup.loads).toBe(0);
  });

  it('BR-21: NCC mới thiếu Group trong PO Pending → lỗi dòng, từ chối (NCC chưa có không tạo được)', async () => {
    const s = setup();
    const files = validSetFiles({
      poPending: (wb) => {
        wb['FINISH PENDING'][1][4] = 'XYZ';
        return wb;
      },
    });
    const err = await s.commit.execute(importInput(files)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect(JSON.stringify((err as ValidationError).details)).toContain('phải bắt đầu bằng LOC_ hoặc FOR_');
    expect(poPendingRows()['FINISH PENDING'][1][4]).toBe('LOC_RM'); // fixture gốc không bị đổi
  });
});
