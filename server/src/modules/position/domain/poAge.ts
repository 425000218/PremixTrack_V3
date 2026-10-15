// Tuổi PO và "PO trễ hạn nhận" (BR-19c bản TASK-034, Q-047). Hàm thuần: ngày chốt và "hôm nay" là tham số (DEC-19).
// Ngày trên dòng PO Pending (cột DeliveryDate) thực chất là ngày tạo PO (PLAN-003 D8).
import type { SystemConfig } from '../../master-data/domain/thresholds.js';

export interface PoAge {
  months: number;
  days: number;
}

const parts = (iso: string) => iso.split('-').map(Number) as [number, number, number];
const pad = (n: number) => String(n).padStart(2, '0');
const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** Cộng `months` tháng; ngày không có trong tháng đích → ngày cuối tháng đích (31/05 + 1 tháng = 30/06, như EDATE của Excel). */
export function addMonths(iso: string, months: number): string {
  const [y, m, d] = parts(iso);
  const index = y * 12 + (m - 1) + months;
  const ty = Math.floor(index / 12);
  const tm = (index % 12) + 1;
  return `${ty}-${pad(tm)}-${pad(Math.min(d, daysInMonth(ty, tm)))}`;
}

/** Số ngày từ `from` tới `to` (to ≥ from). */
function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = parts(from);
  const [ty, tm, td] = parts(to);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000);
}

/** Tuổi PO = số tháng dương lịch đủ, rồi số ngày lẻ, từ ngày tạo tới mốc. Ngày tạo sau mốc → null. */
export function poAge(createdDate: string, refDate: string): PoAge | null {
  if (createdDate > refDate) return null;
  const [cy, cm] = parts(createdDate);
  const [ry, rm] = parts(refDate);
  let months = (ry - cy) * 12 + (rm - cm);
  if (addMonths(createdDate, months) > refDate) months -= 1;
  return { months, days: daysBetween(addMonths(createdDate, months), refDate) };
}

/** Mốc tính tuổi theo cấu hình: SNAPSHOT → ngày chốt C, TODAY → hôm nay. */
export function poAgeRefDate(config: Pick<SystemConfig, 'poAgeReference'>, snapshotDate: string, today: string): string {
  return config.poAgeReference === 'TODAY' ? today : snapshotDate;
}

/** Dòng PO tối thiểu để xét trễ hạn nhận. */
export interface PoAgeLine {
  remainingKg: number;
  /** Ngày tạo PO (YYYY-MM-DD); null khi file không ghi. */
  createdDate: string | null;
}

/** Tuổi của dòng; null khi không có ngày tạo hoặc ngày tạo sau mốc. */
export function lineAge(line: PoAgeLine, refDate: string): PoAge | null {
  return line.createdDate === null ? null : poAge(line.createdDate, refDate);
}

/** BR-19c: còn lại > 0 và tuổi ≥ `lateMonths` tháng. */
export function isPoLateReceipt(line: PoAgeLine, refDate: string, lateMonths: number): boolean {
  if (line.remainingKg <= 0) return false;
  const age = lineAge(line, refDate);
  return age !== null && age.months >= lateMonths;
}

/** Tuổi của dòng trễ hạn nhận cũ nhất (ngày tạo sớm nhất); null khi cặp không có dòng trễ. */
export function oldestLateAge(lines: PoAgeLine[], refDate: string, lateMonths: number): PoAge | null {
  let oldest: string | null = null;
  for (const l of lines) {
    if (isPoLateReceipt(l, refDate, lateMonths) && (oldest === null || l.createdDate! < oldest)) oldest = l.createdDate;
  }
  return oldest === null ? null : poAge(oldest, refDate);
}
