// Trạng thái hiển thị của TO (plan TASK-TO, BR-43, BR-44). Hàm thuần: không đọc CSDL, không đọc đồng hồ hệ thống.
// Ngày dạng 'YYYY-MM-DD' (ngày, không giờ). Công thức đặt ở đây, một nơi (BR-13, DEC-04); SQL chỉ lọc, không tính lại.

export const TRANSFER_STATUSES = ['Created', 'Shipped', 'Received'] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

/** Trạng thái hiển thị của một dòng (TO, nguyên liệu) tại ngày chốt mới nhất (BR-43). */
export type LineDisplayStatus = 'NOT_SHIPPED' | 'IN_TRANSIT' | 'RECEIVED';

/** Trạng thái tổng hợp của cả TO ở đầu trang chi tiết (plan mục 5). */
export type TransferDisplayStatus = LineDisplayStatus | 'PARTIAL';

export interface TransferLineFacts {
  transferStatus: TransferStatus;
  shippedDate: string | null;
  receivedDate: string | null;
}

const MS_PER_DAY = 86_400_000;

/** Số ngày từ `from` đến `to` (YYYY-MM-DD), theo lịch, không phụ thuộc múi giờ máy. */
export function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  return Math.round((b - a) / MS_PER_DAY);
}

/**
 * BR-43: tại ngày chốt C, dòng đang đi đường khi đã xuất (ShippedDate ≤ C) và chưa nhận đến C
 * (ReceivedDate trống hoặc sau C). TO Created chỉ là kế hoạch, không đi đường (BR-20).
 */
export function lineDisplayStatus(line: TransferLineFacts, snapshotDate: string): LineDisplayStatus {
  if (line.transferStatus === 'Created') return 'NOT_SHIPPED';
  if (line.receivedDate !== null && line.receivedDate <= snapshotDate) return 'RECEIVED';
  if (line.shippedDate === null || line.shippedDate > snapshotDate) return 'NOT_SHIPPED';
  return 'IN_TRANSIT';
}

/** BR-44: tuổi đi đường (ngày) = C − ShippedDate; chỉ có khi đang đi đường. */
export function transitAgeDays(line: TransferLineFacts, snapshotDate: string): number | null {
  if (lineDisplayStatus(line, snapshotDate) !== 'IN_TRANSIT' || line.shippedDate === null) return null;
  return daysBetween(line.shippedDate, snapshotDate);
}

/** BR-44: đi đường lâu khi tuổi ≥ N ngày (N = cfg_System.TransitAlertDays). Chỉ hiển thị, không đổi mức. */
export function isLongTransit(age: number | null, alertDays: number): boolean {
  return age !== null && age >= alertDays;
}

/** Trạng thái tổng hợp của một TO từ các dòng của nó (plan mục 5). Không có dòng → null. */
export function transferDisplayStatus(lines: readonly LineDisplayStatus[]): TransferDisplayStatus | null {
  if (lines.length === 0) return null;
  if (lines.includes('IN_TRANSIT')) return 'IN_TRANSIT';
  if (lines.every((s) => s === 'RECEIVED')) return 'RECEIVED';
  if (lines.every((s) => s === 'NOT_SHIPPED')) return 'NOT_SHIPPED';
  return 'PARTIAL';
}
