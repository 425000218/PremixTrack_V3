// Dải thẻ mức nhấp được (AC-POS-01.14): 5 thẻ Nguy cấp / Cảnh báo / Cân đối / Tồn dư / Không nhu cầu, mỗi thẻ hiện số cặp và là nút bật/tắt
// bộ lọc "Mức" (`aria-pressed`). Số do server tính (GET /dashboard/summary), thẻ không tự tính mức hay đếm lại (G3). `extra` là thẻ không nhấp (Tồn bị khóa).
// Màu (AC-POS-01.63): chip biểu tượng + tên mức theo TILE_CHIP của FE (LEVEL_TILE, token `mt-*` của brand.css: rose, hổ phách, lục, lam, xám); thẻ đang chọn viền `primary`.
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { LevelIcon } from './LevelBadge';
import { LEVELS, LEVEL_TILE, toggleLevel, type Level } from './levelStyle';
import { CARD_INTERACTIVE, FOCUS_RING } from './styles';

const TILE = 'flex min-w-0 items-center gap-2 rounded-card border border-line bg-surface-raised px-3 py-1 text-left shadow-card';

export function LevelStrip({
  label,
  counts,
  active,
  onChange,
  extra,
}: {
  label: string;
  /** Số cặp theo mức; null = chưa có (đang tải, lỗi hoặc không đủ quyền) → hiện "—". */
  counts: Record<Level, number> | null;
  /** Mức đang lọc ('' = không lọc). */
  active: string;
  onChange: (level: string) => void;
  extra?: ReactNode;
}) {
  const { t, fmt } = useI18n();
  return (
    <div role="group" aria-label={label} className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
      {LEVELS.map((level) => {
        const pressed = active === level;
        return (
          <button
            key={level}
            type="button"
            data-level-tile={level}
            aria-pressed={pressed}
            onClick={() => onChange(toggleLevel(active, level))}
            className={`${TILE} ${CARD_INTERACTIVE} max-md:min-h-10 ${FOCUS_RING} ${pressed ? 'border-primary bg-primary-tint ring-1 ring-primary' : ''}`}
          >
            <span className="flex min-w-0 flex-1 items-center">
              <span className={`inline-flex min-w-0 items-center gap-1.5 rounded-chip px-2 py-0.5 text-xs font-bold ${LEVEL_TILE[level]}`}>
                <LevelIcon level={level} className="size-3" />
                {t.position.level[level]}
              </span>
            </span>
            <span className="ml-auto whitespace-nowrap text-lg font-semibold tabular-nums">{counts ? fmt.int(counts[level]) : t.position.dash}</span>
          </button>
        );
      })}
      {extra}
    </div>
  );
}

/** Thẻ thông tin không nhấp, cùng khung với thẻ mức (dùng cho "Tồn bị khóa"). */
export function StripStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div data-strip-stat className={TILE} title={hint}>
      <span className="min-w-0 flex-1 text-xs leading-tight text-fg-muted">{label}</span>
      <span className="whitespace-nowrap text-lg font-semibold tabular-nums">{value}</span>
    </div>
  );
}
