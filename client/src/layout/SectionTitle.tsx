// Tiêu đề mục theo ảnh chuẩn của trang LHU (US-ALL-07, AC-ALL-07.14): chữ xanh `primary`, đậm, in hoa, ô vuông đặc 8px (góc 4px) phía trước.
// Màu chỉ qua token: Sáng xanh `#274F9D` (7,80:1 trên trắng), Tối xanh sáng `#8FAEEA` (7,97:1 trên nền tối). Ô vuông trang trí nên aria-hidden.
// Dùng trong Card, Dialog và trang "Tài khoản của tôi"; các trang còn lại chuyển ở M4.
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
    <Tag id={id} ref={headingRef} tabIndex={tabIndex} className={`flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-primary ${className}`}>
      <span aria-hidden="true" className="size-2 shrink-0 rounded-sm bg-primary" />
      <span className="min-w-0">{children}</span>
    </Tag>
  );
}
