// Dựng lưới tuần trả API từ dữ liệu thô của repository: gom dòng (rowsToGrid), đối chiếu phiếu nhận (reconcile, BR-26b), kg → tấn (BR-33).
// Chỉ gọi hàm domain, không có quy tắc riêng (G3).
import { kgToTons, rowsToGrid, weekDays } from '../domain/planRules.js';
import { reconcile } from '../domain/reconcile.js';
import type { PlanWeekData } from '../ports.js';

export interface DeliveryPlanLine {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  poNumber: string | null;
  note: string | null;
  /** Tấn theo 7 ngày Thứ 2 → CN; null = ô trống. */
  planned: (number | null)[];
  /** Đã nhận (tấn) ở ngày nhận thực tế (BR-26b). */
  received: number[];
  /** Còn thiếu = kế hoạch − đã nhận (tấn); âm = giao dư. */
  short: number[];
  plannedTotal: number;
  receivedTotal: number;
  shortTotal: number;
}

export interface DeliveryPlanWeek {
  weekStart: string;
  days: string[];
  /** Mốc chống ghi đè lưới: gửi lại nguyên giá trị khi PUT (Q-003 b); null = tuần chưa có dòng nào. */
  lastUpdatedAt: string | null;
  lines: DeliveryPlanLine[];
}

export function buildPlanWeek(weekStart: string, data: PlanWeekData): DeliveryPlanWeek {
  const grid = rowsToGrid(weekStart, data.rows);
  const { lines } = reconcile(weekStart, grid, data.receipts);
  return {
    weekStart,
    days: weekDays(weekStart),
    lastUpdatedAt: data.lastUpdatedAt,
    lines: lines.map(({ line, receivedKg, shortKg, plannedTotalKg, receivedTotalKg, shortTotalKg }) => ({
      factoryId: line.factoryId,
      factoryCode: line.first.factoryCode,
      materialId: line.materialId,
      materialCode: line.first.materialCode,
      materialName: line.first.materialName,
      supplierId: line.supplierId,
      supplierCode: line.first.supplierCode,
      supplierName: line.first.supplierName,
      supplierShortName: line.first.supplierShortName,
      poNumber: line.poNumber,
      note: line.note,
      planned: line.plannedKg.map((kg) => (kg === null ? null : kgToTons(kg))),
      received: receivedKg.map(kgToTons),
      short: shortKg.map(kgToTons),
      plannedTotal: kgToTons(plannedTotalKg),
      receivedTotal: kgToTons(receivedTotalKg),
      shortTotal: kgToTons(shortTotalKg),
    })),
  };
}
