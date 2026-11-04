// Lớp Tailwind dùng chung cho các màn hình. Chỉ dùng TÊN VAI TRÒ của brand.css (bg-primary, text-fg, border-line…), không lớp màu thô (US-ALL-06, M3).
// Giữ ở một chỗ để nút, ô nhập, thẻ, thông báo trông giống nhau; muốn đổi màu thương hiệu chỉ sửa brand.css.
// Chủ đề Sáng/Tối chạy theo biến CSS nên không cần `dark:`. Phẳng: viền mảnh, góc 4px, không bóng (Q-060).

/** Vòng focus bàn phím: viền 2px màu `primary`, chỉ hiện khi dùng bàn phím (:focus-visible). */
export const FOCUS_RING = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary';

// max-md:min-h-10 max-md:min-w-10 = vùng chạm ≥ 40px ở màn hẹp, cả nút chỉ có biểu tượng (AC-ALL-07.6, AC-ALL-07.15); từ 768px giữ gọn như trước để bảng không đổi bố cục.
const BUTTON_BASE = `inline-flex items-center justify-center gap-2 rounded border px-3 py-1.5 text-sm font-medium transition-colors max-md:min-h-10 max-md:min-w-10 disabled:cursor-not-allowed disabled:opacity-50 ${FOCUS_RING}`;

/** Nút phụ: viền xanh, nền thường. */
export const BUTTON = `${BUTTON_BASE} border-primary bg-surface text-primary hover:bg-primary-tint`;

/** Nút chính: xanh đặc. Đỏ (`accent`) và vàng (`highlight`) KHÔNG bao giờ tô nền nút (AC-ALL-06.10). */
export const BUTTON_PRIMARY = `${BUTTON_BASE} border-primary bg-primary font-semibold text-primary-fg hover:border-primary-hover hover:bg-primary-hover`;

/** Nút trơn: chỉ chữ xanh, có nền khi rê chuột. Dành cho thao tác phụ trong hàng, thanh công cụ. */
export const BUTTON_GHOST = `${BUTTON_BASE} border-transparent text-primary hover:bg-primary-tint`;

/** Nút nguy hiểm (xóa…): màu ngữ nghĩa `danger`, không phải đỏ thương hiệu. */
export const BUTTON_DANGER = `${BUTTON_BASE} border-danger bg-danger font-semibold text-danger-fg hover:border-danger-hover hover:bg-danger-hover`;

/** Ô nhập, ô chọn, vùng văn bản. Viền `line-strong` (≥ 3:1), focus viền + vòng xanh; `aria-invalid` đổi sang viền `danger`. */
export const INPUT =
  'w-full rounded border border-line-strong bg-surface px-3 py-2 text-sm text-fg outline-none placeholder:text-fg-muted focus:border-primary focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-danger aria-invalid:focus:ring-danger/40 max-md:min-h-10';

/** Thẻ phẳng: viền `line`, không bóng. Tiêu đề và dải nền xanh nhạt: dùng `Card` (ui/Card.tsx). */
export const CARD = 'rounded border border-line bg-surface-raised text-fg';

// Thông báo: màu ngữ nghĩa (không dùng màu thương hiệu, kế hoạch 9.7) + vạch trái để nhận ra không chỉ bằng màu nền.
export const ALERT_ERROR = 'rounded border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm text-danger-soft-fg';

export const ALERT_WARN = 'rounded border-l-4 border-warning bg-warning-soft px-3 py-2 text-sm text-warning-soft-fg';

export const ALERT_INFO = 'rounded border-l-4 border-info bg-info-soft px-3 py-2 text-sm text-info-soft-fg';

export const ALERT_OK = 'rounded border-l-4 border-success bg-success-soft px-3 py-2 text-sm text-success-soft-fg';
