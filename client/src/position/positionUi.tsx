// Nhãn, màu và định dạng dùng chung cho bảng vị thế và chi tiết cặp. Chữ lấy từ t (i18n/messages/position.ts); số, ngày qua fmt (AC-ALL-04.5).
import { useMemo } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Formatters, type Messages } from '../i18n';
import { FLAGS, type AlertLevel, type PoAge, type PositionFlag, type UsageDeviation } from './positionApi';

export const LEVEL_CLASS: Record<AlertLevel, string> = {
  CRITICAL: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-200',
  WARNING: 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200',
  OVERSTOCK: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-200',
  BALANCED: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200',
  NO_DEMAND: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
};

/** Cờ chỉ để biết (không phải vấn đề dữ liệu): hiện màu trung tính. */
export const INFO_FLAGS: readonly PositionFlag[] = ['DEMAND_OVERRIDE'];

export const FLAG_OPTIONS = FLAGS;

/**
 * Giá trị nhóm nguyên liệu mà server nhận (dữ liệu danh mục, không dịch: AC-ALL-04.4). "Ngoài premix" viết bằng mã Unicode để không lẫn với
 * chữ giao diện; test noHardcodedVietnamese chỉ đếm chữ hiển thị.
 */
export const MATERIAL_GROUPS = ['Premix', 'Ngo\u{00E0}i premix'] as const;

/** Kg và kg/ngày: một quy ước 1,234.5; giữ tối đa 3 chữ số lẻ như bản trước để số liệu không đổi (chỉ đổi cách hiển thị, G3). */
export const kgText = (fmt: Formatters, v: number | null): string => fmt.dec(v, 3);

/** Chữ và bộ định dạng cho một màn hình: ngày giờ theo múi giờ của tài khoản (APP_TIMEZONE do server trả), không viết cứng múi giờ. */
export function useDisplay() {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const timeZone = user?.timeZone ?? 'UTC'; // màn hình nằm sau RouteGuards nên user luôn có; 'UTC' chỉ để thỏa kiểu
  return useMemo(
    () => ({
      t,
      fmt,
      kg: (v: number | null) => kgText(fmt, v),
      doi: (v: number | null) => fmt.day1(v),
      date: (v: string | null | undefined) => fmt.date(v, timeZone),
      dateTime: (v: string | null | undefined) => fmt.dateTime(v, timeZone),
    }),
    [t, fmt, timeZone],
  );
}

export const levelLabel =(t: Messages, level: AlertLevel): string => t.position.level[level];
export const flagLabel = (t: Messages, flag: PositionFlag): string => t.position.flag[flag];

export function formatAge(t: Messages, age: PoAge | null): string {
  return age === null ? t.position.dash : t.position.age(age.months, age.days);
}

export function LevelBadge({ level }: { level: AlertLevel }) {
  const { t } = useI18n();
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-semibold ${LEVEL_CLASS[level]}`}>{levelLabel(t, level)}</span>;
}

/** Nhãn của một cờ; PO trễ hạn nhận kèm tuổi (BR-19c), tiêu hao lệch kèm chiều và % (BR-51). */
export function flagText(
  t: Messages,
  fmt: Formatters,
  flag: PositionFlag,
  extra: { poLateAge?: PoAge | null; usageDeviation?: UsageDeviation | null } = {},
): string {
  const label = flagLabel(t, flag);
  if (flag === 'PO_LATE_RECEIPT' && extra.poLateAge) return t.position.lateWithAge(label, formatAge(t, extra.poLateAge));
  if (flag === 'USAGE_DEVIATION' && extra.usageDeviation) return t.position.deviation(label, extra.usageDeviation.direction, fmt.day1(extra.usageDeviation.percent));
  return label;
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
  const { t, fmt } = useI18n();
  if (flags.length === 0) return <span className="text-slate-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <span
          key={f}
          className={`rounded px-1.5 py-0.5 text-xs ${INFO_FLAGS.includes(f) ? 'bg-sky-50 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300' : 'bg-amber-50 text-amber-900 dark:bg-amber-900/30 dark:text-amber-200'}`}
        >
          {flagText(t, fmt, f, { poLateAge, usageDeviation })}
        </span>
      ))}
    </span>
  );
}
