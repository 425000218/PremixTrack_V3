// TO chờ xuất, chờ về của một cặp (BR-81) và "sau xuất" (BR-82). Hàm thuần: ngày chốt, hôm nay là tham số. Chỉ để tham khảo,
// không đổi DOI, mức, gợi ý mua hay dự phóng. Cùng tập TO của BR-69 (tập 17 của usp_Position_LoadSnapshot).
import { addDays } from '../../import/domain/dates.js';
import type { Thresholds } from '../../master-data/domain/thresholds.js';
import { round, stockDays, type AlertLevel } from './calculatePosition.js';
import { plannedTransferTotalKg, type PlannedTransferLine } from './projectStock.js';

export interface AfterShip {
  /** max(0, tồn khả dụng − chờ xuất). */
  remainingKg: number;
  /** Số ngày, 1 chữ số. */
  doi: number;
  level: AlertLevel;
}

export interface PendingTransfer {
  outKg: number;
  outCount: number;
  inKg: number;
  inCount: number;
  /** null khi không có TO chờ xuất, cặp NO_DEMAND hoặc không có số tồn ở ngày chốt. */
  afterShip: AfterShip | null;
}

export interface PendingTransferFacts {
  snapshotDate: string;
  /** false: không có dòng On Hand của cặp tại C (BR-15c). */
  hasStock: boolean;
  availableKg: number;
  /** Tiêu hao/ngày chưa làm tròn (0 = NO_DEMAND). */
  dailyKg: number;
  thresholds: Thresholds;
}

// Kg làm tròn 6 chữ số: cộng số lẻ không để sai số dấu phẩy động đẩy mức ở biên.
const kg6 = (v: number) => round(v, 6);

/** null khi cặp không có TO chờ nào. Hai chiều không bù trừ nhau (BR-81). */
export function pendingTransferOf(facts: PendingTransferFacts, lines: readonly PlannedTransferLine[]): PendingTransfer | null {
  if (lines.length === 0) return null;
  const outKg = kg6(plannedTransferTotalKg(lines, 'OUT'));
  const inKg = kg6(plannedTransferTotalKg(lines, 'IN'));
  let afterShip: AfterShip | null = null;
  if (outKg > 0 && facts.hasStock && facts.dailyKg > 0) {
    const remainingKg = kg6(Math.max(0, facts.availableKg - outKg));
    const { doi, level } = stockDays(facts.snapshotDate, remainingKg, facts.dailyKg, facts.thresholds);
    afterShip = { remainingKg, doi: doi ?? 0, level };
  }
  return {
    outKg,
    outCount: lines.filter((l) => l.direction === 'OUT').length,
    inKg,
    inCount: lines.filter((l) => l.direction === 'IN').length,
    afterShip,
  };
}

export interface PendingTransferItem {
  transferNumber: string;
  direction: 'OUT' | 'IN';
  /** Mã nhà máy bên kia: nơi nhận (OUT) hoặc nơi cho (IN). */
  otherFactoryCode: string;
  qtyKg: number;
  /** OUT: ngày xuất dự kiến P; IN: ngày về dự kiến P + TransferLeadDays. */
  date: string;
  /** Ngày xuất dự kiến P đã qua hôm nay mà file ERP chưa báo xuất (vẫn tính, AC-POS-01.101). */
  overdue: boolean;
}

/** Danh sách ở chi tiết cặp, theo ngày xuất dự kiến rồi số TO. */
export function pendingTransferItems(today: string, lines: readonly (PlannedTransferLine & { otherFactoryCode: string })[]): PendingTransferItem[] {
  return [...lines]
    .sort((a, b) => a.plannedShipDate.localeCompare(b.plannedShipDate) || a.transferNumber.localeCompare(b.transferNumber))
    .map((l) => ({
      transferNumber: l.transferNumber,
      direction: l.direction,
      otherFactoryCode: l.otherFactoryCode,
      qtyKg: l.qtyKg,
      date: l.direction === 'OUT' ? l.plannedShipDate : addDays(l.plannedShipDate, l.leadDays),
      overdue: l.plannedShipDate < today,
    }));
}
