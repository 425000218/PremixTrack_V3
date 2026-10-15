// Tiêu hao MTD và số ngày chạy máy của một cặp tại ngày chốt C, từ Wip Issue MTD các ngày chốt cùng tháng (BR-06, BR-15a).
// Thiếu file một ngày chốt (Chủ nhật, ngày lễ; Q-017 chốt phương án a): số phát sinh gộp vào ngày chốt có file kế tiếp,
// tính là một ngày chạy máy. Ngày chốt đầu tiên có dữ liệu trong tháng: lấy nguyên MTD, cũng tính là một ngày.
// Kèm tiêu hao của tháng trước (MTD ngày chốt cuối tháng, số ngày chạy máy) để dùng khi tháng này chưa có số (BR-06b).
import { dailyMovement, type MtdSnapshot } from './dailyMovement.js';

export interface WipIssueMtd {
  snapshotDate: string;
  wipIssueMtdKg: number;
}

export interface ActualUsage {
  /** Wip Issue MTD tại C; null khi Movement không có dòng của cặp tại C. */
  mtdUsageKg: number | null;
  /** Số ngày chốt trong tháng (≤ C) có Wip Issue phát sinh > 0. */
  activeDays: number;
  /** Tháng liền trước C: MTD ở ngày chốt cuối cùng có dòng và số ngày chạy máy; null khi không có dòng nào (BR-06b). */
  previousMonth?: { usageKg: number; activeDays: number } | null;
}

const asSnapshot = (r: WipIssueMtd): MtdSnapshot => ({
  snapshotDate: r.snapshotDate,
  mtd: { receive: 0, wipIssue: r.wipIssueMtdKg, transferIn: 0, transferOut: 0, adjust: 0 },
});

/** Các dòng của một tháng (YYYY-MM), ≤ đến ngày, sắp theo ngày; số ngày chạy máy theo số phát sinh từng ngày. */
function monthRows(history: WipIssueMtd[], month: string, until: string) {
  const rows = history
    .filter((r) => r.snapshotDate.slice(0, 7) === month && r.snapshotDate <= until)
    .sort((a, b) => a.snapshotDate.localeCompare(b.snapshotDate));
  let activeDays = 0;
  rows.forEach((r, i) => {
    const day = dailyMovement(asSnapshot(r), i > 0 ? asSnapshot(rows[i - 1]) : null);
    if (day.flows.wipIssue > 0) activeDays += 1;
  });
  return { rows, activeDays };
}

/** Tháng liền trước của YYYY-MM-DD, dạng YYYY-MM. */
function previousMonthOf(snapshotDate: string): string {
  const y = Number(snapshotDate.slice(0, 4));
  const m = Number(snapshotDate.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
}

export function actualUsage(snapshotDate: string, history: WipIssueMtd[]): ActualUsage {
  const current = monthRows(history, snapshotDate.slice(0, 7), snapshotDate);
  const atC = current.rows.at(-1);

  const prev = monthRows(history, previousMonthOf(snapshotDate), snapshotDate);
  const lastPrev = prev.rows.at(-1);

  return {
    mtdUsageKg: atC?.snapshotDate === snapshotDate ? atC.wipIssueMtdKg : null,
    activeDays: current.activeDays,
    previousMonth: lastPrev ? { usageKg: lastPrev.wipIssueMtdKg, activeDays: prev.activeDays } : null,
  };
}
