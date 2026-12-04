// Gợi ý mua của một cặp tại ngày chốt (FEATURE-08, TASK-029): nơi duy nhất tính lượng gợi ý (DEC-04); frontend không tính lại.
// BR-25: DOI < Critical → 10 ngày tiêu hao; Critical ≤ DOI ≤ Warning → 8 ngày; còn lại 0. Mốc là CriticalDays, WarningDays
// của cfg_System (không theo ghi đè của cặp), so trên DOI đã gom 12 chữ số có nghĩa (BR-09a), không làm tròn 1 số lẻ. BR-25a (sửa bởi Q-110): trừ PO chưa giao, đề nghị đang SENT, đề nghị điều chuyển SENT đến cặp (BR-62), TO Created có ngày xuất dự kiến đến cặp (BR-69) và hàng đang đi đường đến cặp (BR-20).
import { cleanDoi, round } from './calculatePosition.js';

/** Số ngày tiêu hao gợi ý mua theo BR-25. */
export const COVER_DAYS_CRITICAL = 10;
export const COVER_DAYS_WARNING = 8;

export interface SuggestPurchaseInput {
  /** DOI thô (`doiExact` của calculatePosition), coverDaysFor tự gom theo BR-09a; null = NO_DEMAND. */
  doiExact: number | null;
  /** Tiêu hao/ngày dùng để cảnh báo (BR-08), như đang hiển thị. */
  dailyKg: number;
  /** `CriticalDays`, `WarningDays` của cfg_System. */
  criticalDays: number;
  warningDays: number;
  /** PO chưa giao của cặp ở ngày chốt (BR-19b). */
  poPendingKg: number;
  /** Tổng đề nghị đang SENT của cặp. */
  sentKg: number;
  /** Tổng đề nghị điều chuyển đang SENT đến cặp (BR-62). */
  transferInboundKg: number;
  /** Tổng TO Created có ngày xuất dự kiến đến cặp (BR-69). */
  plannedTransferInKg: number;
  /** Hàng đang đi đường đến cặp (BR-20, Q-110). */
  inTransitKg: number;
}

export interface PurchaseSuggestion {
  /** 10, 8 hoặc 0 (không gợi ý). */
  coverDays: number;
  /** Lượng BR-25 = số ngày × tiêu hao/ngày, kg nguyên (BR-01a). */
  baseKg: number;
  /** max(0, lượng BR-25 − PO chưa giao − đang SENT − điều chuyển SENT đến − TO Created đến − đi đường), kg nguyên (BR-25a, BR-62, Q-110). */
  suggestedKg: number;
}

export function coverDaysFor(doiExact: number | null, criticalDays: number, warningDays: number): number {
  if (doiExact === null) return 0; // NO_DEMAND (BR-11)
  const doi = cleanDoi(doiExact); // BR-09a, cùng cách với xếp mức
  if (doi < criticalDays) return COVER_DAYS_CRITICAL;
  if (doi <= warningDays) return COVER_DAYS_WARNING; // DOI đúng mốc Warning vẫn gợi ý (Q-038)
  return 0;
}

export function suggestPurchaseQty(input: SuggestPurchaseInput): PurchaseSuggestion {
  const coverDays = input.dailyKg > 0 ? coverDaysFor(input.doiExact, input.criticalDays, input.warningDays) : 0;
  const baseKg = round(coverDays * input.dailyKg, 0);
  const suggestedKg = Math.max(0, baseKg - input.poPendingKg - input.sentKg - input.transferInboundKg - input.plannedTransferInKg - input.inTransitKg);
  return { coverDays, baseKg, suggestedKg };
}
