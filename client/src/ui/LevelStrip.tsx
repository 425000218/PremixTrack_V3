// Dải thẻ mức nhấp được (AC-POS-01.14, AC-POS-01.72): 5 thẻ Nguy cấp / Cảnh báo / Cân đối / Tồn dư / Không nhu cầu, mỗi thẻ hiện số cặp và là nút
// thêm/bỏ mức đó khỏi bộ lọc "Mức" (chọn được nhiều mức, mỗi thẻ đang chọn `aria-pressed`). Số do server tính (GET /dashboard/summary), thẻ không
// tự tính mức hay đếm lại (G3) và không đổi theo lựa chọn. `extra`: thẻ "Tồn bị khóa" (nút bật/tắt lọc, AC-POS-01.73) và thẻ thông tin không nhấp.
// Đang tải số (`loading`, AC-POS-01.79): ô số là khung chờ `.skeleton` và dải đặt `aria-busy`; "—" chỉ còn khi lỗi hoặc thiếu quyền.
// Màu (AC-POS-01.63): chip biểu tượng + tên mức theo TILE_CHIP của FE (LEVEL_TILE, token `mt-*` của brand.css: rose, hổ phách, lục, lam, xám); thẻ đang chọn viền `primary`.
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { LevelIcon } from './LevelBadge';
import { Skeleton } from './Skeleton';
import { LEVELS, LEVEL_TILE, toggleLevel, type Level } from './levelStyle';
import { CARD_INTERACTIVE, FOCUS_RING } from './styles';

const TILE = 'flex min-w-0 items-center gap-2 rounded-card border border-line bg-surface-raised px-3 py-1 text-left shadow-card';
/** Thẻ bấm được; thẻ đang chọn viền và nền `primary`. */
const toggleTile = (pressed: boolean) => `${TILE} ${CARD_INTERACTIVE} max-md:min-h-10 ${FOCUS_RING} ${pressed ? 'border-primary bg-primary-tint ring-1 ring-primary' : ''}`;

export function LevelStrip({
  label,
  counts,
  loading = false,
  active,
  onChange,
  extra,
}: {
  label: string;
  /** Số cặp theo mức; null = chưa có: đang tải (`loading`) thì khung chờ, lỗi hoặc không đủ quyền thì "—". */
  counts: Record<Level, number> | null;
  loading?: boolean;
  /** Các mức đang lọc (rỗng = không lọc). */
  active: readonly Level[];
  onChange: (levels: Level[]) => void;
  extra?: ReactNode;
}) {
  const { t, fmt } = useI18n();
  return (
    <div role="group" aria-label={label} aria-busy={loading || undefined} className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-7">
      {LEVELS.map((level) => {
        const pressed = active.includes(level);
        return (
          <button key={level} type="button" data-level-tile={level} aria-pressed={pressed} onClick={() => onChange(toggleLevel(active, level))} className={toggleTile(pressed)}>
            <span className="flex min-w-0 flex-1 items-center">
              <span className={`inline-flex min-w-0 items-center gap-1.5 rounded-chip px-2 py-0.5 text-xs font-bold ${LEVEL_TILE[level]}`}>
                <LevelIcon level={level} className="size-3" />
                {t.position.level[level]}
              </span>
            </span>
            <span className="ml-auto whitespace-nowrap text-lg font-semibold tabular-nums">{counts ? fmt.int(counts[level]) : loading ? <LoadingValue /> : t.position.dash}</span>
          </button>
        );
      })}
      {extra}
    </div>
  );
}

/** Số đang tải: khung chờ cho mắt, chữ "Đang tải…" cho trình đọc màn hình. */
function LoadingValue() {
  const { t } = useI18n();
  return (
    <>
      <Skeleton className="h-5 w-8" />
      <span className="sr-only">{t.common.loading}</span>
    </>
  );
}

function StatText({ label, value, loading = false }: { label: string; value: string; loading?: boolean }) {
  return (
    <>
      <span className="min-w-0 flex-1 text-xs leading-tight text-fg-muted">{label}</span>
      <span className="whitespace-nowrap text-lg font-semibold tabular-nums">{loading ? <LoadingValue /> : value}</span>
    </>
  );
}

/** Thẻ thông tin không nhấp, cùng khung với thẻ mức (dùng cho "Nhịp chuẩn"). */
export function StripStat({ label, value, hint, loading = false }: { label: string; value: string; hint?: string; loading?: boolean }) {
  return (
    <div data-strip-stat className={TILE} title={hint} aria-busy={loading || undefined}>
      <StatText label={label} value={value} loading={loading} />
    </div>
  );
}

/** Thẻ số liệu bấm để bật/tắt một bộ lọc (dùng cho "Tồn bị khóa", AC-POS-01.73). `filterName` là tên bộ lọc, đọc kèm nhãn và số của thẻ. */
export function StripToggle({ label, value, filterName, hint, pressed, onToggle, loading = false }: { label: string; value: string; filterName: string; hint?: string; pressed: boolean; onToggle: () => void; loading?: boolean }) {
  const { t } = useI18n();
  return (
    <button type="button" data-strip-toggle aria-pressed={pressed} aria-label={`${filterName}: ${label} ${loading ? t.common.loading : value}`} aria-busy={loading || undefined} title={hint} onClick={onToggle} className={toggleTile(pressed)}>
      <StatText label={label} value={value} loading={loading} />
    </button>
  );
}
