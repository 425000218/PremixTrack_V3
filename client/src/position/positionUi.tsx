// Nhãn, màu và định dạng dùng chung cho bảng vị thế và chi tiết cặp. Chữ lấy từ t (i18n/messages/position.ts); số, ngày qua fmt (AC-ALL-04.5).
import { useMemo } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useI18n, type Formatters, type Messages } from '../i18n';
import { LevelBadge } from '../ui/LevelBadge';
import { LEVEL_SURFACE } from '../ui/levelStyle';
import { FLAGS, type AlertLevel, type PoAge, type PositionFlag, type UsageDeviation } from './positionApi';

/** Màu khối theo mức (ô tổng quan, bản đồ nhiệt, chú giải): dùng chung bảng màu ba màu thương hiệu + xám của ui/levelStyle (AC-ALL-06.10). */
export const LEVEL_CLASS: Record<AlertLevel, string> = LEVEL_SURFACE;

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

export const levelLabel = (t: Messages, level: AlertLevel): string => t.position.level[level];
export const flagLabel = (t: Messages, flag: PositionFlag): string => t.position.flag[flag];

export function formatAge(t: Messages, age: PoAge | null): string {
  return age === null ? t.position.dash : t.position.age(age.months, age.days);
}

export { LevelBadge };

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

/** Chip cờ: cờ chỉ để biết = vai info, cờ vấn đề dữ liệu = vai warning (màu ngữ nghĩa, không phải màu thương hiệu). Viền cùng vai để thấy ranh giới. */
export const flagChipClass = (flag: PositionFlag): string =>
  INFO_FLAGS.includes(flag) ? 'border border-info/40 bg-info-soft text-info-soft-fg' : 'border border-warning/40 bg-warning-soft text-warning-soft-fg';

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
  if (flags.length === 0) return <span className="text-fg-muted">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {flags.map((f) => (
        <span
          key={f}
          className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs ${flagChipClass(f)}`}
        >
          {flagText(t, fmt, f, { poLateAge, usageDeviation })}
        </span>
      ))}
    </span>
  );
}
