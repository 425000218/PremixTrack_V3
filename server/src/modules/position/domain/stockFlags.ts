// Ba cờ bản 3 thêm vào vị thế: tồn không sử dụng (BR-49), cần đặt hàng (BR-50), tiêu hao lệch dự báo (BR-51). Nơi DUY NHẤT tính
// ba cờ này (G3): SQL và giao diện không tính lại. Hàm thuần, ngày dạng 'YYYY-MM-DD' là tham số. Cờ chỉ để biết hoặc cảnh báo, KHÔNG đổi
// mức cảnh báo (BR-10). File này không có ở FE (cờ mới của dự án), nên có test đáp án tính tay riêng (G4).
import { addDays } from '../../import/domain/dates.js';
import type { WipIssueMtd } from './actualUsage.js';
import type { AlertLevel } from './calculatePosition.js';
import { dailyMovement, type MtdSnapshot } from './dailyMovement.js';

/** 3 tham số cfg_System của BR-49 → BR-51 (mặc định 60 ngày, 20 ngày, 30 %). */
export interface StockFlagConfig {
  unusedStockDays: number;
  reorderCoverDays: number;
  usageDeviationPct: number;
}

/** Mã cờ do file này tính. */
export type StockFlag = 'UNUSED_STOCK' | 'REORDER_NEEDED' | 'USAGE_DEVIATION';

const asSnapshot = (r: WipIssueMtd): MtdSnapshot => ({
  snapshotDate: r.snapshotDate,
  mtd: { receive: 0, wipIssue: r.wipIssueMtdKg, transferIn: 0, transferOut: 0, adjust: 0 },
});

/**
 * Số ngày chốt trong cửa sổ (C − N, C] có Wip Issue phát sinh > 0 (BR-15a: số một ngày = MTD − MTD ngày chốt liền trước cùng tháng;
 * ngày chốt đầu tháng lấy nguyên MTD). Thiếu file một ngày (Chủ nhật, ngày lễ): phát sinh gộp vào ngày chốt có file kế tiếp (Q-017).
 * `history` cần có các ngày chốt từ đầu tháng của (C − N) để ngày đầu cửa sổ có ngày liền trước.
 */
export function activeDaysInWindow(history: readonly WipIssueMtd[], snapshotDate: string, windowDays: number): number {
  const from = addDays(snapshotDate, -windowDays); // ngày C − N: nằm NGOÀI cửa sổ
  const rows = history.filter((r) => r.snapshotDate <= snapshotDate).sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  let active = 0;
  rows.forEach((r, i) => {
    if (r.snapshotDate <= from) return;
    const day = dailyMovement(asSnapshot(r), i > 0 ? asSnapshot(rows[i - 1]) : null);
    if (day.flows.wipIssue > 0) active += 1;
  });
  return active;
}

/**
 * Đủ dữ liệu Movement cho N ngày: file Movement sớm nhất của hệ thống có ngày chốt ≤ C − N (null: chưa nạp file nào).
 * Chưa đủ thì KHÔNG gắn cờ (BR-49), để dữ liệu mới nạp vài ngày không báo nhầm "không sử dụng".
 */
export const hasMovementCoverage = (movementFirstDate: string | null, snapshotDate: string, windowDays: number) =>
  movementFirstDate !== null && movementFirstDate <= addDays(snapshotDate, -windowDays);

export interface UnusedStockInput {
  /** SOH tại C; null (không có dòng On Hand) coi như 0. */
  sohKg: number | null;
  history: readonly WipIssueMtd[];
  snapshotDate: string;
  /** Ngày chốt sớm nhất có file Movement trong hệ thống; null = chưa nạp. */
  movementFirstDate: string | null;
  unusedStockDays: number;
}

/** BR-49: SOH > 0, đủ dữ liệu Movement cho N ngày và không có Wip Issue phát sinh trong N ngày tính tới C. */
export function isUnusedStock(input: UnusedStockInput): boolean {
  if ((input.sohKg ?? 0) <= 0) return false;
  if (!hasMovementCoverage(input.movementFirstDate, input.snapshotDate, input.unusedStockDays)) return false;
  return activeDaysInWindow(input.history, input.snapshotDate, input.unusedStockDays) === 0;
}

/**
 * BR-50: có nhu cầu (mức khác NO_DEMAND) và số ngày được bảo vệ (BR-16a, đúng số đang hiển thị, đã làm tròn 1 chữ số)
 * nhỏ hơn ngưỡng. Bằng ngưỡng thì chưa gắn cờ.
 */
export const isReorderNeeded = (level: AlertLevel, coverDoi: number | null, reorderCoverDays: number) =>
  level !== 'NO_DEMAND' && coverDoi !== null && coverDoi < reorderCoverDays;

export interface UsageDeviationInput {
  /** Nhu cầu tháng đang dùng (số sửa tay, không có thì dự báo); null = không có. */
  demandMonthKg: number | null;
  standardMonthDays: number;
  mtdUsageKg: number | null;
  /** Số ngày chạy máy tháng này. */
  activeDays: number;
  minActiveDays: number;
  usageDeviationPct: number;
}

export interface UsageDeviation {
  direction: 'UP' | 'DOWN';
  /** Độ lệch tuyệt đối, % làm tròn 1 chữ số (luôn > ngưỡng). */
  percent: number;
}

/** Gom về 12 chữ số có nghĩa trước khi so sánh, cùng quy ước với `round` của calculatePosition (tránh 30,000000000000004 > 30). */
const clean = (v: number) => Number(v.toPrecision(12));

/**
 * BR-51: nhu cầu tháng > 0, số ngày chạy máy tháng này ≥ MinActiveDays và
 * |thực tế/ngày − chuẩn/ngày| ÷ chuẩn/ngày > ngưỡng %. Thực tế/ngày = MTD ÷ số ngày chạy máy (BR-06), chuẩn/ngày = nhu cầu tháng ÷
 * ngày chuẩn của tháng (BR-05); cả hai chưa làm tròn. Bằng ngưỡng thì chưa gắn cờ.
 */
export function usageDeviation(input: UsageDeviationInput): UsageDeviation | null {
  const { demandMonthKg, mtdUsageKg } = input;
  // Ngưỡng không phải số hữu hạn (cấu hình thiếu) thì không gắn cờ, thay vì gắn cờ cho mọi cặp.
  if (!Number.isFinite(input.usageDeviationPct)) return null;
  if (demandMonthKg === null || demandMonthKg <= 0 || mtdUsageKg === null) return null;
  if (input.activeDays < input.minActiveDays || input.activeDays <= 0) return null;
  const standardDaily = demandMonthKg / input.standardMonthDays;
  const actualDaily = mtdUsageKg / input.activeDays;
  const deviationPct = clean(((actualDaily - standardDaily) / standardDaily) * 100);
  if (Math.abs(deviationPct) <= input.usageDeviationPct) return null;
  return { direction: deviationPct > 0 ? 'UP' : 'DOWN', percent: Math.round(Math.abs(deviationPct) * 10) / 10 };
}
