// Repository giả cho e2e R2 "Nhập theo NCC" (M15 bước B3): lọc trong bộ nhớ theo đúng ý nghĩa tham số của usp_Report_SupplierReceipts
// (khoảng ngày hai đầu, nhà máy, nguyên liệu, NCC, tìm, phạm vi @OnlyUserID). Dữ liệu ảo (BR-30). Nhà máy: 1 DN, 4 BD (HG trong fake khác).
import type { SupplierReceipt } from '../../src/modules/reports/domain/supplierReceipts.js';
import type { SupplierReceiptsFilter, SupplierReceiptsRepository } from '../../src/modules/reports/supplier-receipts.ports.js';

export const FAKE_C = '2026-11-18';

const base = { factoryId: 4, factoryCode: 'BD', factoryName: 'Bình Dương', materialId: 10, materialCode: 'M01', materialName: 'Vitamin A' };
const supA = { supplierId: 1, supplierCode: 'S1', supplierName: 'NCC A' };
const supB = { supplierId: 2, supplierCode: 'S2', supplierName: 'NCC B' };
const supC = { supplierId: 3, supplierCode: 'S3', supplierName: 'NCC C' };

/**
 * AC-RPT-02.2 (nhà máy BD): A 03/11 4.000; A 16/11 5.000 và 18/11 4.500; B 17/11 2.000; kèm hai phiếu ngoài khoảng 01/11 – 18/11.
 * NCC C ở nhà máy DN: một phiếu 05/11 (700 kg) và 25 nguyên liệu khác nhau ngày 10/11 (10 kg) để thử phân trang (26 dòng).
 */
export function fakeSupplierReceipts(): SupplierReceipt[] {
  const list: SupplierReceipt[] = [
    { ...base, ...supA, receiptNumber: 'P1', inventoryDate: '2026-11-03', receivedQtyKg: 4000 },
    { ...base, ...supA, receiptNumber: 'P2', inventoryDate: '2026-11-16', receivedQtyKg: 5000 },
    { ...base, ...supA, receiptNumber: 'P3', inventoryDate: '2026-11-18', receivedQtyKg: 4500 },
    { ...base, ...supB, receiptNumber: 'P4', inventoryDate: '2026-11-17', receivedQtyKg: 2000 },
    { ...base, ...supA, receiptNumber: 'P5', inventoryDate: '2026-10-30', receivedQtyKg: 700 },
    { ...base, ...supA, receiptNumber: 'P6', inventoryDate: '2026-11-19', receivedQtyKg: 800 },
  ];
  const dn = { factoryId: 1, factoryCode: 'DN', factoryName: 'Đà Nẵng' };
  list.push({ ...dn, ...supC, materialId: 99, materialCode: 'M99', materialName: 'Khoáng 99', receiptNumber: 'PC0', inventoryDate: '2026-11-05', receivedQtyKg: 700 });
  for (let i = 0; i < 25; i++) {
    const code = `X${String(i + 1).padStart(2, '0')}`;
    list.push({ ...dn, ...supC, materialId: 100 + i, materialCode: code, materialName: `Nguyên liệu ${code}`, receiptNumber: `PC${i + 1}`, inventoryDate: '2026-11-10', receivedQtyKg: 10 });
  }
  return list;
}

export class FakeSupplierReceiptsRepository implements SupplierReceiptsRepository {
  readonly calls: SupplierReceiptsFilter[] = [];

  constructor(
    private readonly receipts: SupplierReceipt[] = fakeSupplierReceipts(),
    /** Nhà máy gán cho tài khoản (như sys_User_Factory). */
    private readonly assigned: (userId: number) => number[] = () => [],
    private readonly snapshot: string | null = FAKE_C,
  ) {}

  async list(filter: SupplierReceiptsFilter): Promise<SupplierReceipt[]> {
    this.calls.push(filter);
    const q = filter.search?.toLowerCase();
    const factories = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    return this.receipts.filter(
      (r) =>
        r.inventoryDate >= filter.from &&
        r.inventoryDate <= filter.to &&
        (filter.factoryId === null || r.factoryId === filter.factoryId) &&
        (filter.materialId === undefined || r.materialId === filter.materialId) &&
        (filter.supplierId === undefined || r.supplierId === filter.supplierId) &&
        (factories === null || factories.includes(r.factoryId)) &&
        (q === undefined || [r.supplierCode, r.supplierName, r.materialCode, r.materialName].some((v) => v.toLowerCase().includes(q))),
    );
  }

  async latestSnapshotDate(): Promise<string | null> {
    return this.snapshot;
  }
}
