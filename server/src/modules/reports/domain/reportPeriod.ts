// Kỳ báo cáo và khoảng ngày dùng chung năm báo cáo (BR-74; Q-128; AC-RPT-00.7). Hàm thuần: ngày là chuỗi 'YYYY-MM-DD'
// (lịch UTC của chuỗi, không phụ thuộc múi giờ máy), không đọc thời gian hệ thống (G9). Gom tuần, tháng chỉ ở đây (G3): SP trả dòng theo ngày.
import { ValidationError, type ErrorDetail } from '../../../common/errors.js';
import { addDays, parseIsoDate } from '../../import/domain/dates.js';

export const REPORT_GRANULARITIES = ['day', 'week', 'month'] as const;
export type ReportGranularity = (typeof REPORT_GRANULARITIES)[number];

/** Số ngày tối đa của khoảng (tính cả hai đầu) theo kiểu kỳ (Q-128): ngày 92, tuần và tháng 366. */
export const MAX_RANGE_DAYS: Readonly<Record<ReportGranularity, number>> = { day: 92, week: 366, month: 366 };

export interface ReportRange {
  from: string;
  to: string;
  granularity: ReportGranularity;
}

/** Một kỳ của trục biểu đồ, bảng. `start`, `end` là ngày đầu, cuối của cả kỳ; `partial` = khoảng cắt ngang kỳ (BR-74). */
export interface ReportPeriod {
  key: string;
  label: string;
  /** Nhãn ngắn cho trục biểu đồ hẹp: ngày và tuần `dd/MM` (ngày đầu kỳ), tháng `MM/yyyy`. Nhãn đầy đủ `label` ở chú thích và văn bản thay thế. */
  shortLabel: string;
  start: string;
  end: string;
  partial: boolean;
}

const MS_PER_DAY = 86_400_000;
const utc = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const pad = (n: number) => String(n).padStart(2, '0');
const ddmm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const ddmmyyyy = (iso: string) => `${ddmm(iso)}/${iso.slice(0, 4)}`;

/** Số ngày của khoảng `from` → `to`, tính cả hai đầu (from = to → 1). */
export function daysInclusive(from: string, to: string): number {
  return Math.round((utc(to) - utc(from)) / MS_PER_DAY) + 1;
}

/** Thứ 2 của tuần chứa ngày `iso` (tuần Thứ 2 → Chủ nhật, như BR-26c). */
export function weekStartOf(iso: string): string {
  const weekday = new Date(`${iso}T00:00:00Z`).getUTCDay(); // CN = 0
  return addDays(iso, -((weekday + 6) % 7));
}

/** Ngày cuối tháng chứa `iso`. */
function monthEndOf(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

/** Ngày đầu, cuối của kỳ chứa ngày `iso`. */
function periodBounds(iso: string, granularity: ReportGranularity): { start: string; end: string } {
  if (granularity === 'day') return { start: iso, end: iso };
  if (granularity === 'week') {
    const start = weekStartOf(iso);
    return { start, end: addDays(start, 6) };
  }
  return { start: `${iso.slice(0, 7)}-01`, end: monthEndOf(iso) };
}

/** Khóa kỳ chứa ngày `iso`: ngày `YYYY-MM-DD`, tuần = Thứ 2 `YYYY-MM-DD`, tháng `YYYY-MM`. Mỗi ngày thuộc đúng một kỳ. */
export function periodKeyOf(iso: string, granularity: ReportGranularity): string {
  if (granularity === 'month') return iso.slice(0, 7);
  return periodBounds(iso, granularity).start;
}

/** Nhãn kỳ (BR-74): ngày `dd/MM/yyyy`; tuần "dd/MM – dd/MM/yyyy" (Thứ 2 và Chủ nhật); tháng `MM/yyyy`. */
export function periodLabel(start: string, end: string, granularity: ReportGranularity): string {
  if (granularity === 'day') return ddmmyyyy(start);
  if (granularity === 'week') return `${ddmm(start)} – ${ddmmyyyy(end)}`;
  return `${start.slice(5, 7)}/${start.slice(0, 4)}`;
}

/** Nhãn ngắn của kỳ (trục biểu đồ): ngày, tuần lấy ngày đầu kỳ `dd/MM`; tháng `MM/yyyy`. */
export function periodShortLabel(start: string, granularity: ReportGranularity): string {
  return granularity === 'month' ? `${start.slice(5, 7)}/${start.slice(0, 4)}` : ddmm(start);
}

/**
 * Kiểm khoảng ngày và kiểu kỳ (BR-74, Q-128): ngày đúng dạng và có thật, kiểu kỳ trong danh sách, `from ≤ to`,
 * số ngày không vượt MAX_RANGE_DAYS. Sai → ValidationError (400) kèm trường lỗi (AC-RPT-00.7).
 */
export function validateReportRange(input: { from?: string; to?: string; granularity?: string }): ReportRange {
  const details: ErrorDetail[] = [];
  const from = input.from === undefined ? null : parseIsoDate(input.from);
  const to = input.to === undefined ? null : parseIsoDate(input.to);
  if (from === null) details.push({ field: 'from', message: 'from phải là ngày YYYY-MM-DD' });
  if (to === null) details.push({ field: 'to', message: 'to phải là ngày YYYY-MM-DD' });
  const granularity = (REPORT_GRANULARITIES as readonly string[]).includes(input.granularity ?? '') ? (input.granularity as ReportGranularity) : null;
  if (granularity === null) details.push({ field: 'granularity', message: `Kiểu kỳ chỉ là: ${REPORT_GRANULARITIES.join(', ')}` });
  if (from !== null && to !== null) {
    if (from > to) details.push({ field: 'from', message: 'Ngày bắt đầu phải trước hoặc bằng ngày kết thúc' });
    else if (granularity !== null && daysInclusive(from, to) > MAX_RANGE_DAYS[granularity]) {
      details.push({ field: 'to', message: `Khoảng ngày tối đa ${MAX_RANGE_DAYS[granularity]} ngày với kiểu kỳ này` });
    }
  }
  if (details.length > 0 || from === null || to === null || granularity === null) throw new ValidationError('Khoảng ngày báo cáo không hợp lệ', details);
  return { from, to, granularity };
}

/** Các kỳ phủ khoảng `from` → `to` (đã kiểm), theo thứ tự thời gian; kỳ bị khoảng cắt ngang có `partial` (BR-74). */
export function buildPeriods(range: ReportRange): ReportPeriod[] {
  const periods: ReportPeriod[] = [];
  let day = range.from;
  while (day <= range.to) {
    const { start, end } = periodBounds(day, range.granularity);
    periods.push({
      key: periodKeyOf(day, range.granularity),
      label: periodLabel(start, end, range.granularity),
      shortLabel: periodShortLabel(start, range.granularity),
      start,
      end,
      partial: start < range.from || end > range.to,
    });
    day = addDays(end, 1);
  }
  return periods;
}

/** Ngày `iso` có nằm trong khoảng (gồm hai đầu) không: dòng ngoài khoảng không cộng vào kỳ (BR-74, kỳ không trọn). */
export const inRange = (iso: string, range: Pick<ReportRange, 'from' | 'to'>): boolean => iso >= range.from && iso <= range.to;

/** `YYYY-MM` của tháng trước tháng chứa `iso` (mặc định R3: từ ngày 1 tháng trước đến C, Q-128). */
export function previousMonth(iso: string): string {
  const y = Number(iso.slice(0, 4));
  const m = Number(iso.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${pad(m - 1)}`;
}
