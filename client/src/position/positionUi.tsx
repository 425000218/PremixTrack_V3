// Nhãn, màu và định dạng dùng chung cho bảng vị thế và chi tiết cặp.
import { FLAGS, type AlertLevel, type PoAge, type PositionFlag, type UsageDeviation } from './positionApi';

export const LEVEL_LABEL: Record<AlertLevel, string> = {
  CRITICAL: 'Nguy cấp',
  WARNING: 'Cảnh báo',
  OVERSTOCK: 'Tồn dư',
  BALANCED: 'Cân đối',
  NO_DEMAND: 'Không nhu cầu',
};

export const LEVEL_CLASS: Record<AlertLevel, string> = {
  CRITICAL: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
  WARNING: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  OVERSTOCK: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
  BALANCED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  NO_DEMAND: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
};

export const FLAG_LABEL: Record<PositionFlag, string> = {
  MISSING_SOH: 'Thiếu SOH',
  MISSING_FORECAST: 'Thiếu dự báo',
  MISSING_MOVEMENT: 'Thiếu Movement',
  FEW_ACTIVE_DAYS: 'Ít ngày chạy máy',
  BLOCKED_EXCEEDS_SOH: 'Khóa lớn hơn tồn',
  MISSING_PO_PENDING: 'Chưa nạp PO Pending',
  PO_LATE_RECEIPT: 'PO trễ hạn nhận',
  PREV_MONTH_USAGE: 'Dùng nhịp tháng trước',
  DEMAND_OVERRIDE: 'Nhu cầu sửa tay',
  FORECAST_NEWER_THAN_OVERRIDE: 'Forecast mới hơn số sửa tay',
  UNUSED_STOCK: 'Tồn không sử dụng',
  REORDER_NEEDED: 'Cần đặt hàng',
  USAGE_DEVIATION: 'Tiêu hao lệch dự báo',
};

/** Cờ chỉ để biết (không phải vấn đề dữ liệu): hiện màu trung tính. */
export const INFO_FLAGS: readonly PositionFlag[] = ['DEMAND_OVERRIDE'];

export const FLAG_OPTIONS = FLAGS;

const NUMBER = new Intl.NumberFormat('en-US');
export const formatKg = (v: number | null) => (v === null ? '—' : NUMBER.format(v));
export const formatDoi = (v: number | null) => (v === null ? '—' : v.toFixed(1));
export const formatKgDay = (v: number | null) => (v === null ? '—' : NUMBER.format(v));

/** Ngày YYYY-MM-DD → DD/MM/YYYY (không đổi múi giờ). */
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function formatAge(age: PoAge | null): string {
  return age === null ? '—' : `${age.months} tháng ${age.days} ngày`;
}

export function LevelBadge({ level }: { level: AlertLevel }) {
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${LEVEL_CLASS[level]}`}>{LEVEL_LABEL[level]}</span>;
}

/** Nhãn của một cờ; PO trễ hạn nhận kèm tuổi (BR-19c), tiêu hao lệch kèm chiều và % (BR-51). */
export function flagText(flag: PositionFlag, extra: { poLateAge?: PoAge | null; usageDeviation?: UsageDeviation | null } = {}): string {
  if (flag === 'PO_LATE_RECEIPT' && extra.poLateAge) return `${FLAG_LABEL[flag]} (${formatAge(extra.poLateAge)})`;
  if (flag === 'USAGE_DEVIATION' && extra.usageDeviation) {
    const { direction, percent } = extra.usageDeviation;
    return `${FLAG_LABEL[flag]}: ${direction === 'UP' ? 'tăng' : 'giảm'} ${percent.toFixed(1)}%`;
  }
  return FLAG_LABEL[flag];
}

export function FlagChips({
  flags,
  poLateAge,
  usageDeviation,
}: {
  flags: PositionFlag[];
  poLateAge?: PoAge | null;
  usageDeviation?: UsageDeviation | null;
}) {
  if (flags.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <span
          key={f}
          className={`rounded px-1.5 py-0.5 text-xs ${INFO_FLAGS.includes(f) ? 'bg-sky-50 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300' : 'bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200'}`}
        >
          {flagText(f, { poLateAge, usageDeviation })}
        </span>
      ))}
    </span>
  );
}
