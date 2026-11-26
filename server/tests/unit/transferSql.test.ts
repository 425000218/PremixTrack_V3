// Test tĩnh SP của module TO (plan TASK-TO): không cần CSDL. Cột sắp xếp phía API khớp CASE trong SP; SP không tính
// công thức (G3), không dùng RAISERROR (G7), không nối chuỗi SQL. Bản chạy trên DB thật: tests/db/transfer.db.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TRANSFER_SORT_COLUMNS } from '../../src/modules/transfer/ports.js';

const repoRoot = path.resolve(__dirname, '../../..');
const read = (file: string) => readFileSync(path.join(repoRoot, 'database/procedures/transfer', file), 'utf8');
const list = read('usp_Transfer_List.sql');
const detail = read('usp_Transfer_GetByNumber.sql');

describe('usp_Transfer_List', () => {
  it.each(TRANSFER_SORT_COLUMNS)('có CASE sắp xếp cho cột %s (khớp TRANSFER_SORT_COLUMNS)', (column) => {
    expect(list).toContain(`N'${column}'`);
  });

  it('phân trang bằng OFFSET/FETCH và trả TotalItems đứng đầu', () => {
    expect(list).toMatch(/OFFSET ISNULL\(@Offset, 0\) ROWS/);
    expect(list).toMatch(/SELECT COUNT\(\*\) AS TotalItems/);
  });

  it('phạm vi nhà máy theo mẫu usp_FactoryMaterial_List (kho đi HOẶC kho đến)', () => {
    expect(list).toMatch(/uf\.FactoryID = t\.FromFactoryID OR uf\.FactoryID = t\.ToFactoryID/);
  });

  it('lấy ngày chốt mới nhất không tính lần nạp MASTER', () => {
    expect(list).toMatch(/BatchType IN \(N'ONHAND', N'MOVEMENT', N'PO_PENDING', N'POR', N'TRANSFER'\)/);
    expect(list).not.toMatch(/\bMASTER\b/);
  });

  it('không tính trạng thái hiển thị hay tuổi trong SQL (G3); chỉ có điều kiện lọc', () => {
    expect(list).not.toMatch(/DATEDIFF/);
    expect(list).not.toMatch(/\bCASE WHEN .* THEN N'(Đang|Đã|Chưa)/);
  });

  it('không lộ ScrappedQtyKg, PostedQtyKg (BR-47)', () => {
    expect(list).not.toMatch(/ScrappedQtyKg/);
    expect(list).not.toMatch(/PostedQtyKg/);
  });

  it('chỉ THROW, không RAISERROR (G7)', () => {
    expect(list).toMatch(/THROW;/);
    expect(list).not.toMatch(/RAISERROR/i);
  });
});

describe('usp_Transfer_GetByNumber', () => {
  it('trả hai tập: ngày chốt và các dòng của số TO', () => {
    expect(detail).toMatch(/SELECT @SnapshotDate AS SnapshotDate, @TransitAlertDays AS TransitAlertDays;/);
    expect(detail).toMatch(/WHERE t\.TransferNumber = @TransferNumber/);
  });

  it('không tính công thức và không lộ ScrappedQtyKg, PostedQtyKg (BR-47)', () => {
    expect(detail).not.toMatch(/DATEDIFF/);
    expect(detail).not.toMatch(/ScrappedQtyKg/);
    expect(detail).not.toMatch(/PostedQtyKg/);
  });
});
