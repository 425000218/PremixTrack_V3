// Đối chiếu kế hoạch giao với phiếu nhận (POR) trong một tuần — BR-26b, hàm thuần (FEATURE-07, TASK-028).
// (1) Phiếu khớp dòng có PO khi `PONumber` hoặc `PAGNumber` của phiếu bằng số PO của dòng (cùng NM, NL);
// (2) phiếu còn lại khớp dòng không PO cùng (NM, NL, NCC); mỗi phiếu tính một lần, không khớp → không tính vào đâu.
// Lượng nhận nằm ở ngày nhận thực tế; còn thiếu = kế hoạch − đã nhận theo ngày và tổng tuần (âm = giao dư).
import { DAYS_PER_WEEK, weekDays, type GridLine } from './planRules.js';

export interface PlanReceipt {
  factoryId: number;
  materialId: number;
  supplierId: number;
  poNumber: string;
  pagNumber: string | null;
  inventoryDate: string;
  receivedKg: number;
}

export interface ReconciledLine<L extends GridLine> {
  line: L;
  receivedKg: number[];
  shortKg: number[];
  plannedTotalKg: number;
  receivedTotalKg: number;
  shortTotalKg: number;
}

/**
 * Nhiều dòng lưới cùng khớp một phiếu (cùng PO khác ghi chú; nhiều dòng không PO cùng NCC): chọn MỘT dòng nhận phiếu.
 * `candidates` theo thứ tự dòng lưới (đã ≥ 1 phần tử); `dayIndex` = ngày nhận của phiếu (0 = Thứ 2 … 6 = CN).
 */
function pickLine<L extends GridLine>(candidates: L[], dayIndex: number): L {
  // Ưu tiên dòng có kế hoạch đúng ngày nhận ("xe hôm nay đã tới"); không dòng nào có → dòng đầu tiên của lưới.
  // Nhiều dòng cùng có kế hoạch ngày đó → dòng đứng trước (thứ tự lưới ổn định: mã NM, NL, NCC, PO, ghi chú, PlanID).
  return candidates.find((l) => l.plannedKg[dayIndex] !== null) ?? candidates[0];
}

export function reconcile<L extends GridLine>(
  weekStart: string,
  lines: L[],
  receipts: PlanReceipt[],
): { lines: ReconciledLine<L>[]; unmatched: PlanReceipt[] } {
  const days = weekDays(weekStart);
  const received = lines.map(() => Array<number>(DAYS_PER_WEEK).fill(0));
  const unmatched: PlanReceipt[] = [];

  for (const r of receipts) {
    const d = days.indexOf(r.inventoryDate);
    if (d < 0) continue; // ngoài tuần: không thuộc lưới này
    const samePair = (l: L) => l.factoryId === r.factoryId && l.materialId === r.materialId;
    let candidates = lines.filter((l) => samePair(l) && l.poNumber !== null && (l.poNumber === r.poNumber || l.poNumber === r.pagNumber));
    if (candidates.length === 0) candidates = lines.filter((l) => samePair(l) && l.poNumber === null && l.supplierId === r.supplierId);
    if (candidates.length === 0) {
      unmatched.push(r);
      continue;
    }
    received[lines.indexOf(pickLine(candidates, d))][d] += r.receivedKg;
  }

  return {
    lines: lines.map((line, i) => {
      const receivedKg = received[i];
      const shortKg = line.plannedKg.map((p, d) => (p ?? 0) - receivedKg[d]);
      const plannedTotalKg = line.plannedKg.reduce<number>((s, p) => s + (p ?? 0), 0);
      const receivedTotalKg = receivedKg.reduce((s, v) => s + v, 0);
      return { line, receivedKg, shortKg, plannedTotalKg, receivedTotalKg, shortTotalKg: plannedTotalKg - receivedTotalKg };
    }),
    unmatched,
  };
}
