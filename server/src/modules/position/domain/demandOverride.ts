// Nhu cầu tháng sửa tay theo cặp (BR-05a, BR-05b, TASK-032): chọn dòng áp dụng tại ngày chốt C và dòng mới nhất của
// (cặp, tháng). Bảng chỉ thêm dòng; dòng có demandKg null là "bỏ sửa tay". Hàm thuần, ngày dạng 'YYYY-MM-DD'.

export interface DemandOverrideLine {
  overrideId: number;
  /** Ngày 1 của tháng M. */
  periodMonth: string;
  effectiveDate: string;
  /** null = bỏ sửa tay từ ngày áp dụng. */
  demandKg: number | null;
}

/** Ngày 1 của tháng chứa ngày `date`. */
export const monthOf = (date: string) => `${date.slice(0, 7)}-01`;

/** Mới hơn: ngày áp dụng lớn hơn, bằng nhau thì dòng thêm sau (id lớn hơn). */
const newer = (a: DemandOverrideLine, b: DemandOverrideLine) =>
  a.effectiveDate !== b.effectiveDate ? a.effectiveDate > b.effectiveDate : a.overrideId > b.overrideId;

/** Dòng mới nhất trong danh sách (trạng thái hiện tại của một cặp, một tháng); null khi rỗng. */
export function latestOverride<T extends DemandOverrideLine>(rows: readonly T[]): T | null {
  let best: T | null = null;
  for (const r of rows) if (best === null || newer(r, best)) best = r;
  return best;
}

/**
 * BR-05b: số sửa tay áp dụng tại C — trong các dòng có tháng = tháng của C và ngày áp dụng ≤ C, lấy dòng mới nhất.
 * Dòng đó là "bỏ sửa tay" hoặc không có dòng nào → null (dùng dự báo theo BR-14).
 */
export function pickDemandOverride<T extends DemandOverrideLine>(rows: readonly T[], snapshotDate: string): (T & { demandKg: number }) | null {
  const month = monthOf(snapshotDate);
  const picked = latestOverride(rows.filter((r) => r.periodMonth === month && r.effectiveDate <= snapshotDate));
  return picked && picked.demandKg !== null ? (picked as T & { demandKg: number }) : null;
}

/** Version Forecast có ngày lập sau ngày áp dụng của số sửa tay → nhắc xem lại (BR-05a). */
export const isForecastNewer = (effectiveDate: string, forecastVersionDate: string | null) =>
  forecastVersionDate !== null && forecastVersionDate > effectiveDate;
