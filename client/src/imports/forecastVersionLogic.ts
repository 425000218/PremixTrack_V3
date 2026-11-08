// Logic THUẦN của bảng "File dự báo đã nạp" (US-SUP-11; BR-55, BR-57; Q-070, Q-074): lý do tắt nút "Chọn làm file chốt", ngày hiệu lực
// hiển thị trong hộp xác nhận, nút nào hiện ở dòng nào. Không React, không gọi API, để test trong server/tests/unit.
// Quyết định chọn dự báo (usage, selectable) do SERVER tính một lần (G3); ở đây chỉ chọn câu giải thích và đổi ngày sang chữ.

export type ForecastUsage = 'SELECTED' | 'DEFAULT' | null;

/** Vì sao nút "Chọn làm file chốt" tắt (API chỉ trả selectable = false, lý do suy từ ngày chốt mới nhất). */
export type DisabledReason = 'NO_SNAPSHOT' | 'MONTH' | 'AFTER_SNAPSHOT' | 'UNKNOWN';

const monthStart = (ymd: string) => `${ymd.slice(0, 7)}-01`;

/** Ngày 1 của tháng liền sau `periodMonth` (YYYY-MM-01). */
export function nextMonthStart(periodMonth: string): string {
  const y = Number(periodMonth.slice(0, 4));
  const m = Number(periodMonth.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
}

/** Tháng chọn được: tháng của ngày chốt mới nhất và tháng sau (Q-070). */
export function isEditableMonth(periodMonth: string, latestSnapshotDate: string | null): boolean {
  if (latestSnapshotDate === null) return false;
  const current = monthStart(latestSnapshotDate);
  return periodMonth === current || periodMonth === nextMonthStart(current);
}

export function disabledReason(
  row: { periodMonth: string; versionDate: string; selectable: boolean },
  latestSnapshotDate: string | null,
): DisabledReason | null {
  if (row.selectable) return null;
  if (latestSnapshotDate === null) return 'NO_SNAPSHOT';
  if (!isEditableMonth(row.periodMonth, latestSnapshotDate)) return 'MONTH';
  if (row.versionDate > latestSnapshotDate) return 'AFTER_SNAPSHOT';
  return 'UNKNOWN';
}

/**
 * Ngày hiệu lực mặc định (BR-57) = max(ngày chốt mới nhất, ngày 1 của tháng). Chỉ để HIỆN trong hộp xác nhận: yêu cầu gửi lên
 * KHÔNG kèm effectiveDate nên server tự quyết cùng quy tắc này.
 */
export function defaultEffectiveDate(latestSnapshotDate: string, periodMonth: string): string {
  return latestSnapshotDate > periodMonth ? latestSnapshotDate : periodMonth;
}

export type RowAction = 'SELECT' | 'RESET';

/** Dòng đang "Đã chọn" thì nút là "Về mặc định"; mọi dòng khác là "Chọn làm file chốt". */
export const actionOf = (usage: ForecastUsage): RowAction => (usage === 'SELECTED' ? 'RESET' : 'SELECT');

/**
 * Chọn đúng file đang là MẶC ĐỊNH không đổi số dự báo hiện tại, chỉ "ghim" nó để file mới nạp sau không thay được: nút ghi "Ghim file này"
 * (vẫn gọi cùng API chọn file chốt, hộp xác nhận nói rõ là giữ số hiện tại).
 */
export const isPin = (usage: ForecastUsage): boolean => usage === 'DEFAULT';

/** Tháng lọc mặc định của bảng = tháng của ngày chốt mới nhất (YYYY-MM); rỗng khi chưa nạp ngày chốt nào. */
export const defaultMonthFilter = (latestSnapshotDate: string | null): string => (latestSnapshotDate ? latestSnapshotDate.slice(0, 7) : '');

/** Thân yêu cầu PUT /imports/forecast/selection: về mặc định = versionDate null; không gửi effectiveDate (server tự quyết). */
export function selectionBody(row: { periodMonth: string; factoryId: number; versionDate: string }, action: RowAction) {
  return { periodMonth: row.periodMonth.slice(0, 7), factoryId: row.factoryId, versionDate: action === 'RESET' ? null : row.versionDate };
}

/** "2026-10-01" → "10/2026". */
export const monthLabel = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;
