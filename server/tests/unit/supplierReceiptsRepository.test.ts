// Repository R2 (M15 bước B3): ngày chốt C lấy từ usp_DataFreshness_Get (cột LatestSnapshotDate), cùng nguồn với R1 và thanh "Dữ liệu đến";
// tham số gọi usp_Report_SupplierReceipts đủ và đúng tên. Dùng ProcedureService giả, không cần CSDL.
import { describe, expect, it } from 'vitest';
import type { ProcedureService, ProcParams } from '../../src/database/procedure.service.js';
import { SqlSupplierReceiptsRepository } from '../../src/modules/reports/repositories/sql-supplier-receipts.repository.js';

function fakeProcedures(result: Record<string, unknown>[]) {
  const calls: { procedure: string; params?: ProcParams }[] = [];
  const service = {
    async query(procedure: string, params?: ProcParams) {
      calls.push({ procedure, params });
      return result;
    },
  } as unknown as ProcedureService;
  return { calls, service };
}

describe('SqlSupplierReceiptsRepository', () => {
  it('ngày chốt C: usp_DataFreshness_Get, cột LatestSnapshotDate (Date → YYYY-MM-DD); không dùng usp_Position_ListSnapshotDates', async () => {
    const { calls, service } = fakeProcedures([{ LatestSnapshotDate: new Date('2026-11-18T00:00:00Z') }]);
    expect(await new SqlSupplierReceiptsRepository(service).latestSnapshotDate()).toBe('2026-11-18');
    expect(calls.map((c) => c.procedure)).toEqual(['usp_DataFreshness_Get']);
  });

  it('chưa nạp gì (LatestSnapshotDate null hoặc không có dòng) → null', async () => {
    expect(await new SqlSupplierReceiptsRepository(fakeProcedures([{ LatestSnapshotDate: null }]).service).latestSnapshotDate()).toBeNull();
    expect(await new SqlSupplierReceiptsRepository(fakeProcedures([]).service).latestSnapshotDate()).toBeNull();
  });

  it('list: gọi usp_Report_SupplierReceipts với @From, @To, @FactoryID, @MaterialID, @SupplierID, @Search, @OnlyUserID và đổi cột sang trường domain', async () => {
    const { calls, service } = fakeProcedures([
      { ReceiptNumber: 'P1', InventoryDate: new Date('2026-11-03T00:00:00Z'), FactoryID: 4, FactoryCode: 'BD', FactoryName: null, SupplierID: 1, SupplierCode: 'S1', SupplierName: 'NCC A', MaterialID: 10, MaterialCode: 'M01', MaterialName: 'Vitamin A', ReceivedQtyKg: '4000' },
    ]);
    const rows = await new SqlSupplierReceiptsRepository(service).list({ from: '2026-11-01', to: '2026-11-18', factoryId: null, supplierId: 1, onlyUserId: 7 });
    expect(calls[0].procedure).toBe('usp_Report_SupplierReceipts');
    expect(Object.keys(calls[0].params ?? {}).sort()).toEqual(['FactoryID', 'From', 'MaterialID', 'OnlyUserID', 'Search', 'SupplierID', 'To']);
    expect(calls[0].params?.OnlyUserID.value).toBe(7);
    expect(rows).toEqual([
      { receiptNumber: 'P1', inventoryDate: '2026-11-03', factoryId: 4, factoryCode: 'BD', factoryName: null, supplierId: 1, supplierCode: 'S1', supplierName: 'NCC A', materialId: 10, materialCode: 'M01', materialName: 'Vitamin A', receivedQtyKg: 4000 },
    ]);
  });
});
