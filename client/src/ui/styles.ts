// Lớp Tailwind dùng chung cho các màn hình. Chỉ dùng TÊN VAI TRÒ của brand.css (bg-primary, text-fg, border-line, rounded-card, shadow-card…), không lớp màu thô, không số px (US-ALL-06, M3).
// Giữ ở một chỗ để nút, ô nhập, thẻ, thông báo trông giống nhau; muốn đổi màu hay bo góc thương hiệu chỉ sửa brand.css (docs/operations/doi-thuong-hieu.md).
// Chủ đề Sáng/Tối chạy theo biến CSS nên không cần `dark:`. Hình dáng theo bản mẫu đã duyệt 18/11/2026 (AC-ALL-06.27 → .31): viền mảnh, bo theo vai trò
// (`rounded-control` cho nút/ô nhập, `rounded-card` cho thẻ), bóng nhẹ `shadow-card`, rê chuột nhấc bằng `shadow-lift`. Chuyển động tắt khi `prefers-reduced-motion` (index.css).

/** Vòng focus bàn phím: viền 2px màu `primary`, chỉ hiện khi dùng bàn phím (:focus-visible). */
export const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

/** Chuyển động chung của nút, ô nhập, thẻ, hàng bảng (150ms). Tắt hết khi người dùng chọn giảm chuyển động (index.css). */
export const TRANSITION = 'transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out';

// max-md:min-h-10 max-md:min-w-10 = vùng chạm ≥ 40px ở màn hẹp, cả nút chỉ có biểu tượng (AC-ALL-07.6, AC-ALL-07.15); từ 768px giữ gọn như trước để bảng không đổi bố cục.
const BUTTON_BASE = `inline-flex items-center justify-center gap-2 rounded-control border px-3 py-1.5 text-sm font-medium ${TRANSITION} max-md:min-h-10 max-md:min-w-10 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

/** Nút phụ: viền xanh, nền thường; rê chuột nền xanh nhạt. */
export const BUTTON = `${BUTTON_BASE} border-primary bg-surface text-primary hover:bg-primary-tint`;

/** Nút chính: xanh đặc, có bóng nhẹ, rê chuột nhấc 1px. Đỏ (`accent`) và vàng (`highlight`) KHÔNG bao giờ tô nền nút (AC-ALL-06.10). */
export const BUTTON_PRIMARY = `${BUTTON_BASE} border-primary bg-primary font-semibold text-primary-fg shadow-card hover:-translate-y-px hover:border-primary-hover hover:bg-primary-hover hover:shadow-lift`;

/** Nút trơn: chỉ chữ xanh, có nền khi rê chuột. Dành cho thao tác phụ trong hàng, thanh công cụ. */
export const BUTTON_GHOST = `${BUTTON_BASE} border-transparent text-primary hover:bg-primary-tint`;

/** Nút trơn nguy hiểm: chữ/biểu tượng màu `danger`, nền đỏ nhạt khi rê chuột. Dành cho thao tác nguy hiểm dạng biểu tượng trong hàng bảng (Đặt lại mật khẩu, Xóa ở màn Tài khoản, AC-ADM-01.5): vẫn nhận ra bằng màu cảnh báo mà không chiếm chỗ như nút đỏ đặc. */
export const BUTTON_GHOST_DANGER = `${BUTTON_BASE} border-transparent text-danger hover:bg-danger-soft hover:text-danger-soft-fg`;

/** Nút nguy hiểm (xóa…): màu ngữ nghĩa `danger`, không phải đỏ thương hiệu. */
export const BUTTON_DANGER = `${BUTTON_BASE} border-danger bg-danger font-semibold text-danger-fg shadow-card hover:-translate-y-px hover:border-danger-hover hover:bg-danger-hover hover:shadow-lift`;

/** Ô nhập, ô chọn, vùng văn bản. Viền `line-strong` (≥ 3:1), focus viền + vòng xanh; `aria-invalid` đổi sang viền `danger`. */
export const INPUT = `w-full rounded-control border border-line-strong bg-surface px-3 py-2 text-sm text-fg outline-none ${TRANSITION} placeholder:text-fg-muted hover:border-primary/60 focus:border-primary focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger aria-invalid:focus:ring-danger/40 max-md:min-h-10`;

/** Thẻ: viền mảnh `line`, bo `card`, bóng nhẹ. Tiêu đề và dải nền xanh nhạt: dùng `Card` (ui/Card.tsx). */
export const CARD = 'rounded-card border border-line bg-surface-raised text-fg shadow-card';

/** Thẻ bấm được (ô số liệu, ô mức): rê chuột nhấc 2px, bóng nổi, viền chuyển sang xanh (bản mẫu đã duyệt). Ghép SAU `CARD`. */
export const CARD_INTERACTIVE = `${TRANSITION} hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift`;

// Thông báo: màu ngữ nghĩa (không dùng màu thương hiệu, kế hoạch 9.7). Không vạch mép trái (chủ dự án duyệt 01/12/2026, AC-ALL-07.21): nghĩa đọc bằng nền nhạt, màu chữ và nội dung.
/**
 * Công tắc nhiều nấc ở chân thanh bên, chân ngăn kéo và màn Đăng nhập (AC-ALL-07.27): khung nền xám nhạt không viền đậm, nấc cao 26px,
 * nấc đang chọn nền `surface`, chữ `primary`, vòng 1px. Dưới 768px vùng chạm 44px: nấc rộng 44px, chiều cao nới bằng `::after` (±9px).
 */
export const SEGMENT_GROUP = 'inline-flex shrink-0 gap-0.5 rounded-control bg-surface-muted p-0.5';
export const SEGMENT =
  'relative inline-flex h-[26px] min-w-[30px] items-center justify-center rounded px-2 text-xs font-medium text-fg-muted hover:text-primary focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aria-pressed:bg-surface aria-pressed:font-bold aria-pressed:text-primary aria-pressed:ring-1 aria-pressed:ring-line max-md:min-w-11 max-md:after:absolute max-md:after:inset-x-0 max-md:after:-inset-y-[9px]';
/** Dải biểu tượng (80px): nút 30px chỉ hiện giá trị hiện tại, bấm đổi sang giá trị kế tiếp. */
export const SEGMENT_COMPACT =
  'inline-flex size-[30px] shrink-0 items-center justify-center rounded-control bg-surface-muted text-xs font-bold text-primary hover:bg-primary-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

export const ALERT_ERROR = 'rounded-control bg-danger-soft px-3 py-2 text-sm text-danger-soft-fg';

export const ALERT_WARN = 'rounded-control bg-warning-soft px-3 py-2 text-sm text-warning-soft-fg';

export const ALERT_INFO = 'rounded-control bg-info-soft px-3 py-2 text-sm text-info-soft-fg';

export const ALERT_OK = 'rounded-control bg-success-soft px-3 py-2 text-sm text-success-soft-fg';
