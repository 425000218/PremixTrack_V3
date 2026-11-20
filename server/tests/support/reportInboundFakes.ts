// Repository giả cho R1 Lịch nhập (e2e, không cần CSDL). Trả dữ liệu đã đặt sẵn và ghi lại bộ lọc service gửi xuống (để kiểm khoảng
// mặc định, phạm vi `@OnlyUserID`). Không lọc theo nhà máy: việc lọc theo phạm vi do domain làm, SP kiểm ở tests/db/reportInboundSchedule.db.test.ts.
import type { InboundScheduleData, InboundScheduleFilter, InboundScheduleRepository } from '../../src/modules/reports/ports.js';

const BD = { factoryId: 1, factoryCode: 'BD', factoryName: 'Bình Dương' };
const DN = { factoryId: 2, factoryCode: 'DN', factoryName: 'Đồng Nai' };
const A = { supplierId: 1, supplierCode: 'A', supplierName: 'NCC A' };
const B = { supplierId: 2, supplierCode: 'B', supplierName: 'NCC B' };

/** Số liệu R1 của US-RPT-01 (AC-RPT-01.1, .2), C = 18/11/2026, TransferLeadDays = 2. */
export function sampleInboundData(): InboundScheduleData {
  return {
    snapshotDate: '2026-11-18',
    plans: [
      { ...BD, ...A, planDate: '2026-11-17', plannedQtyKg: 10000 },
      { ...BD, ...A, planDate: '2026-11-20', plannedQtyKg: 8000 },
      { ...BD, ...A, planDate: '2026-11-24', plannedQtyKg: 12000 },
    ],
    receipts: [
      { ...BD, ...A, inventoryDate: '2026-11-17', receivedQtyKg: 9500 },
      { ...BD, ...B, inventoryDate: '2026-11-18', receivedQtyKg: 2000 },
    ],
    transfers: [
      { transferNumber: 'TO-1', materialId: 1, from: DN, to: BD, transferStatus: 'Received', shippedDate: '2026-11-14', receivedDate: '2026-11-18', transferQtyKg: 3000, shippedQtyKg: 3000, receivedQtyKg: 3000, plannedShipDate: null },
      { transferNumber: 'TO-2', materialId: 1, from: DN, to: BD, transferStatus: 'Shipped', shippedDate: '2026-11-18', receivedDate: null, transferQtyKg: 1500, shippedQtyKg: 1500, receivedQtyKg: 0, plannedShipDate: null },
    ],
    requests: [{ requestCode: 'TR-1', materialId: 1, from: DN, to: BD, requestedQtyKg: 2500, needByDate: '2026-11-25' }],
    poRemainingKg: 10000,
  };
}

/** Một dòng kế hoạch mỗi ngày trong tháng 11/2026 (30 dòng khi gom kỳ ngày) để kiểm phân trang. */
export function manyDaysInboundData(): InboundScheduleData {
  const plans = Array.from({ length: 30 }, (_, i) => ({ ...BD, ...A, planDate: `2026-11-${String(i + 1).padStart(2, '0')}`, plannedQtyKg: 100 * (i + 1) }));
  return { snapshotDate: '2026-11-18', plans, receipts: [], transfers: [], requests: [], poRemainingKg: 0 };
}

export class FakeInboundScheduleRepository implements InboundScheduleRepository {
  data: InboundScheduleData = sampleInboundData();
  leadDays = 2;
  readonly calls: InboundScheduleFilter[] = [];

  async load(filter: InboundScheduleFilter): Promise<InboundScheduleData> {
    this.calls.push(filter);
    return this.data;
  }

  async latestSnapshotDate(): Promise<string | null> {
    return this.data.snapshotDate;
  }

  async transferLeadDays(): Promise<number> {
    return this.leadDays;
  }
}
