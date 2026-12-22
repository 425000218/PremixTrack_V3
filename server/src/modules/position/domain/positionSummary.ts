// Hàng tổng của bảng Vị thế (AC-POS-01.69 → .70, chủ dự án duyệt 27/11/2026 theo mẫu hàng tổng của bảng Excel theo dõi vị thế):
// tính trên MỌI dòng đang lọc/tìm (không chỉ trang đang hiện), như SUBTOTAL(9, …) của Excel. Cột kg cộng thẳng; tỷ lệ và số ngày
// TÍNH LẠI từ các tổng (không lấy trung bình các dòng), như K16/L16 và I16/(L16/28) của Excel. Hàm thuần, một nơi (G3).
import { daysToDate, round } from './calculatePosition.js';
import { usageVsForecast, type UsagePaceStatus } from './usageVsForecast.js';

/** Các trường của một dòng vị thế mà hàng tổng cần (PositionRow + mốc dự phóng của GET /position thỏa kiểu này). */
export interface SummarizableRow {
  sohKg: number;
  blockedKg: number;
  availableKg: number;
  prevMonthUsageKg: number | null;
  mtdUsageKg: number | null;
  forecastMonthKg: number | null;
  demandMonthKg: number | null;
  dailyKgExact: number;
  actualDailyKg: number;
  stdDailyKg: number | null;
  inTransitKg: number;
  delivery7dKg: number;
  poPendingKg: number;
  orderByDate?: string | null;
  needByDate?: string | null;
}

export interface PositionSummary {
  rowCount: number;
  sohKg: number;
  blockedKg: number;
  availableKg: number;
  prevMonthUsageKg: number;
  mtdUsageKg: number;
  forecastMonthKg: number;
  /** AC-POS-01.120: Σ nhu cầu tháng đang dùng (số sửa tay nếu có, không thì dự báo) trên mọi dòng; số chính của cột "Dự báo" ở hàng tổng. */
  demandMonthKg: number;
  dailyKg: number;
  actualDailyKg: number;
  stdDailyKg: number;
  inTransitKg: number;
  delivery7dKg: number;
  poPendingKg: number;
  /** Ngưỡng % gộp = Σ MTD ÷ Σ nhu cầu tháng × 100, chỉ trên các dòng có cả MTD và nhu cầu tháng > 0 (cùng điều kiện với Ngưỡng % từng dòng). */
  usagePct: number | null;
  /** Nhịp chuẩn của ngày chốt (BR-37): ngày của C ÷ số ngày của tháng × 100. */
  pacePct: number;
  usagePaceStatus: UsagePaceStatus | null;
  /** DOI gộp = Σ khả dụng ÷ Σ tiêu hao/ngày, chỉ trên các dòng có tiêu hao/ngày > 0 (dòng NO_DEMAND không có DOI); 1 chữ số. */
  doi: number | null;
  /** Ngày chốt + phần nguyên của DOI gộp (như ngày hết hàng từng dòng). */
  stockoutDate: string | null;
  /** Số ngày được bảo vệ gộp = (Σ khả dụng + Σ đi đường + Σ PO) ÷ Σ tiêu hao/ngày, cùng tập dòng với DOI gộp (BR-16a). */
  coverDoi: number | null;
  /** Ngày chốt + phần nguyên của số ngày được bảo vệ gộp (AC-POS-01.75), cùng quy tắc với `stockoutDate` gộp. */
  coverStockoutDate: string | null;
  /** Mốc sớm nhất trong các dòng (dòng gấp nhất); null khi không dòng nào có mốc. */
  earliestOrderByDate: string | null;
  earliestNeedByDate: string | null;
}

const kg = (v: number) => round(v, 2);
const sumOf = <T>(rows: readonly T[], pick: (r: T) => number | null) => rows.reduce((t, r) => t + (pick(r) ?? 0), 0);
const earliest = (dates: (string | null | undefined)[]) => dates.reduce<string | null>((min, d) => (d && (min === null || d < min) ? d : min), null);

export function summarizePositions(rows: readonly SummarizableRow[], snapshotDate: string): PositionSummary {
  const paired = rows.filter((r) => r.mtdUsageKg !== null && r.demandMonthKg !== null && r.demandMonthKg > 0);
  const pace =
    paired.length === 0
      ? usageVsForecast(null, null, snapshotDate)
      : usageVsForecast(sumOf(paired, (r) => r.mtdUsageKg), sumOf(paired, (r) => r.demandMonthKg), snapshotDate);

  const withDemand = rows.filter((r) => r.dailyKgExact > 0);
  const daily = sumOf(withDemand, (r) => r.dailyKgExact);
  const doiExact = daily > 0 ? sumOf(withDemand, (r) => r.availableKg) / daily : null;
  const coverExact = daily > 0 ? sumOf(withDemand, (r) => r.availableKg + r.inTransitKg + r.poPendingKg) / daily : null;

  return {
    rowCount: rows.length,
    sohKg: kg(sumOf(rows, (r) => r.sohKg)),
    blockedKg: kg(sumOf(rows, (r) => r.blockedKg)),
    availableKg: kg(sumOf(rows, (r) => r.availableKg)),
    prevMonthUsageKg: kg(sumOf(rows, (r) => r.prevMonthUsageKg)),
    mtdUsageKg: kg(sumOf(rows, (r) => r.mtdUsageKg)),
    forecastMonthKg: kg(sumOf(rows, (r) => r.forecastMonthKg)),
    demandMonthKg: kg(sumOf(rows, (r) => r.demandMonthKg)),
    dailyKg: kg(sumOf(rows, (r) => r.dailyKgExact)),
    actualDailyKg: kg(sumOf(rows, (r) => r.actualDailyKg)),
    stdDailyKg: kg(sumOf(rows, (r) => r.stdDailyKg)),
    inTransitKg: kg(sumOf(rows, (r) => r.inTransitKg)),
    delivery7dKg: kg(sumOf(rows, (r) => r.delivery7dKg)),
    poPendingKg: kg(sumOf(rows, (r) => r.poPendingKg)),
    usagePct: pace.pct,
    pacePct: pace.pacePct,
    usagePaceStatus: pace.status,
    doi: doiExact === null ? null : round(doiExact, 1),
    stockoutDate: daysToDate(snapshotDate, doiExact),
    coverDoi: coverExact === null ? null : round(coverExact, 1),
    coverStockoutDate: daysToDate(snapshotDate, coverExact),
    earliestOrderByDate: earliest(rows.map((r) => r.orderByDate)),
    earliestNeedByDate: earliest(rows.map((r) => r.needByDate)),
  };
}
