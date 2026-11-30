// Tiêu đề mục (US-ALL-07, AC-ALL-07.14 sửa theo D1, chủ dự án duyệt 30/11/2026): chữ thường (không in hoa), đậm, cỡ `text-sm`, màu chữ chính `fg`
// (token trung tính), không chấm hay ô vuông trang trí. Xanh `primary` để dành cho thứ bấm được và trạng thái đang chọn, không dùng cho tiêu đề.
// Dùng trong Card, Dialog và trang "Tài khoản của tôi".
import type { ReactNode, Ref } from 'react';

export function SectionTitle({
  children,
  as: Tag = 'h2',
  className = '',
  id,
  headingRef,
  tabIndex,
}: {
  children: ReactNode;
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
  id?: string;
  /** Cho hook `useRevealOnOpen` (ui/) chuyển focus vào tiêu đề; kèm `tabIndex={-1}`. */
  headingRef?: Ref<HTMLHeadingElement>;
  tabIndex?: number;
}) {
  return (
    <Tag id={id} ref={headingRef} tabIndex={tabIndex} className={`min-w-0 text-sm font-bold text-fg ${className}`}>
      {children}
    </Tag>
  );
}
