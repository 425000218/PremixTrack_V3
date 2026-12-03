// Dải thẻ đếm theo mức dùng chung cho Vị thế và Bảng điều khiển (AC-VIE-01.13, sửa 03/12/2026): cùng khung, cùng chip, khác hành vi theo prop:
// Vị thế truyền `active` + `onChange` (thẻ là nút bật/tắt lọc tại chỗ), Bảng điều khiển truyền `levelTo` (thẻ là liên kết sang Vị thế).
// Vị thế (AC-POS-01.14, AC-POS-01.72): 5 thẻ Nguy cấp / Cảnh báo / Cân đối / Tồn dư / Không nhu cầu, mỗi thẻ hiện số cặp và là nút
// thêm/bỏ mức đó khỏi bộ lọc "Mức" (chọn được nhiều mức, mỗi thẻ đang chọn `aria-pressed`). Số do server tính (GET /dashboard/summary), thẻ không
// tự tính mức hay đếm lại (G3) và không đổi theo lựa chọn. `extra`: thẻ "Tồn bị khóa" (nút bật/tắt lọc, AC-POS-01.73) và thẻ thông tin không nhấp.
// Bố cục (AC-POS-01.82) theo độ rộng của chính dải (container query, vì thanh bên đổi bề rộng nội dung): mỗi nhãn, mỗi số một dòng, thẻ cùng cao;
// hẹp thì nhãn trên, số dưới; từ 1400 px nhãn và số cùng hàng. Dưới 940 px chia 2 / 3 / 4 cột, thẻ cuối (nhịp chuẩn) lấp phần còn lại của hàng.
// Đang tải số (`loading`, AC-POS-01.79): ô số là khung chờ `.skeleton` và dải đặt `aria-busy`; "—" chỉ còn khi lỗi hoặc thiếu quyền.
// Màu (AC-POS-01.63; sửa 03/12/2026: chủ dự án bỏ icon mức, chỉ chữ + màu): chip tên mức theo TILE_CHIP của FE (LEVEL_TILE, token `mt-*` của brand.css: rose, hổ phách, lục, lam, xám); thẻ đang chọn viền `primary`.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import { Skeleton } from './Skeleton';
import { LEVELS, LEVEL_TILE, toggleLevel, type Level } from './levelStyle';
import { CARD_INTERACTIVE, FOCUS_RING } from './styles';

const TILE =
  'flex min-w-0 flex-col items-start justify-center rounded-card border border-line bg-surface-raised px-2.5 py-1 text-left shadow-card @min-[1400px]:flex-row @min-[1400px]:items-center @min-[1400px]:justify-between @min-[1400px]:gap-2 @min-[1400px]:px-3';
/** Số của thẻ: luôn một dòng. */
const VALUE = 'min-h-6 whitespace-nowrap text-lg leading-6 font-semibold tabular-nums @min-[1400px]:min-h-7 @min-[1400px]:leading-7';
/**
 * Thẻ liên kết (Bảng điều khiển, AC-VIE-01.18): thẻ đủ rộng thì chip / nhãn và số cùng hàng, số sát phải, giữa theo chiều dọc; không đủ chỗ (theo bề rộng
 * của chính thẻ, kể cả khi số dài) thì `flex-wrap` đưa số xuống dưới, thẳng mép trái của chip.
 */
const LINK_TILE = 'flex min-h-14 min-w-0 flex-wrap content-center items-center justify-between gap-x-2 gap-y-1 rounded-card border border-line bg-surface-raised px-3 py-2 text-left shadow-card';
const LINK_VALUE = 'whitespace-nowrap text-xl leading-7 font-semibold tabular-nums';
const linkTile = `${LINK_TILE} ${CARD_INTERACTIVE} ${FOCUS_RING}`;
/** Từ 940 px: 7 cột rộng theo nội dung (thẻ nhãn dài được rộng hơn); `minmax(0,…)` để dải không đẩy trang cuộn ngang. */
const GRID = 'grid grid-cols-2 gap-2 @min-[480px]:grid-cols-3 @min-[640px]:grid-cols-4 @min-[940px]:grid-cols-[repeat(7,minmax(0,auto))]';
/** Dải không có thẻ "Nhịp chuẩn" (Bảng điều khiển): 6 thẻ chia hết 2, 3 và 6 cột; từ 940 px cột rộng theo nội dung (như dải Vị thế) để thẻ chữ dài ("Tồn bị khóa") vẫn vừa một hàng. */
const GRID_SIX = 'grid grid-cols-2 gap-2 @min-[480px]:grid-cols-3 @min-[940px]:grid-cols-[repeat(6,minmax(0,auto))]';
/** Thẻ cuối lấp phần trống của hàng cuối khi chia 2 / 3 / 4 cột. */
const LAST_TILE_SPAN = 'col-span-2 @min-[480px]:col-span-3 @min-[640px]:col-span-2 @min-[940px]:col-span-1';
/** Thẻ bấm được; thẻ đang chọn viền và nền `primary`. */
const toggleTile = (pressed: boolean) => `${TILE} ${CARD_INTERACTIVE} max-md:min-h-10 ${FOCUS_RING} ${pressed ? 'border-primary bg-primary-tint ring-1 ring-primary' : ''}`;

export function LevelStrip({
  label,
  counts,
  loading = false,
  extra,
  ...mode
}: {
  label: string;
  /** Số cặp theo mức; null = chưa có: đang tải (`loading`) thì khung chờ, lỗi hoặc không đủ quyền thì "—". */
  counts: Record<Level, number> | null;
  loading?: boolean;
  extra?: ReactNode;
} & (
  | {
      /** Các mức đang lọc (rỗng = không lọc). */
      active: readonly Level[];
      onChange: (levels: Level[]) => void;
    }
  | {
      /** Thẻ là liên kết: đường dẫn khi bấm và tên truy cập của thẻ (AC-VIE-01.13). */
      levelTo: (level: Level) => string;
      levelAria: (level: Level) => string;
    }
)) {
  const { t, fmt } = useI18n();
  return (
    <div className="@container">
      <div role="group" aria-label={label} aria-busy={loading || undefined} className={'levelTo' in mode ? GRID_SIX : GRID}>
        {LEVELS.map((level) => {
          const chip = <span className={`inline-flex items-center whitespace-nowrap rounded-chip px-2 py-0.5 text-xs font-bold ${LEVEL_TILE[level]}`}>{t.position.level[level]}</span>;
          const value = counts ? fmt.int(counts[level]) : loading ? <LoadingValue /> : t.position.dash;
          if ('levelTo' in mode)
            return (
              <Link key={level} to={mode.levelTo(level)} data-level-tile={level} aria-label={mode.levelAria(level)} className={linkTile}>
                {chip}
                <span className={LINK_VALUE}>{value}</span>
              </Link>
            );
          const pressed = mode.active.includes(level);
          return (
            <button key={level} type="button" data-level-tile={level} aria-pressed={pressed} onClick={() => mode.onChange(toggleLevel(mode.active, level))} className={toggleTile(pressed)}>
              {chip}
              <span className={VALUE}>{value}</span>
            </button>
          );
        })}
        {extra}
      </div>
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
      <span className="whitespace-nowrap text-xs leading-5 text-fg-muted">{label}</span>
      <span className={VALUE}>{loading ? <LoadingValue /> : value}</span>
    </>
  );
}

/** Thẻ số liệu cùng khung với thẻ mức, mở màn khác (Bảng điều khiển: "Tồn bị khóa" → /blocks); không có `to` (thiếu quyền) thì chỉ để xem. */
export function StripLink({ label, value, hint, to }: { label: string; value: string; hint?: string; to?: string }) {
  const body = (
    <>
      <span className="whitespace-nowrap text-xs leading-5 text-fg-muted">{label}</span>
      <span className={LINK_VALUE}>{value}</span>
    </>
  );
  if (!to)
    return (
      <div data-strip-link className={LINK_TILE} title={hint}>
        {body}
      </div>
    );
  return (
    <Link data-strip-link to={to} title={hint} className={linkTile}>
      {body}
    </Link>
  );
}

/** Thẻ thông tin không nhấp, cùng khung với thẻ mức (dùng cho "Nhịp chuẩn"). */
export function StripStat({ label, value, hint, loading = false }: { label: string; value: string; hint?: string; loading?: boolean }) {
  return (
    <div data-strip-stat className={`${TILE} ${LAST_TILE_SPAN}`} title={hint} aria-busy={loading || undefined}>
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
