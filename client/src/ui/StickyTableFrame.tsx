// Khung bảng có tiêu đề cột cố định (AC-LAY-06.7 → .9, thay bản dịch tiêu đề bằng JavaScript đã gây nháy).
// Từ 768px, khung là VÙNG CUỘN hai chiều (`overflow: auto`) có chiều cao giới hạn; `<th>` dính bằng CSS thuần `position: sticky; top: 0`
// (index.css, chọn theo `[data-table-frame]`), nên trình duyệt tự giữ tiêu đề ngay trong luồng cuộn, không có sự kiện scroll, không trễ khung hình.
// Cột đầu ghim `sticky left` (DataTable); ô giao tiêu đề × cột ghim z-25, cao hơn ô tiêu đề thường z-20 và ô ghim thân z-10.
// Chiều cao:
//  - `fill` (DataTable): khung lấp phần màn hình còn lại bằng `flex-1` (xem quy tắc `.table-fill` trong index.css), thấp nhất 22,5rem để không bị ép còn vài dòng.
//    Trần `max-h` chỉ là phương án dự phòng khi một trang bọc bảng bằng khối không phải flex.
//  - không `fill` (bảng viết tay): chỉ có trần theo chiều cao màn hình, bảng ngắn thì giữ chiều cao tự nhiên.
// `relative`: văn bản ẩn `sr-only` (absolute) trong ô bảng lấy khung làm gốc nên bị cắt theo khung, không kéo dài vùng cuộn của trang.
// Dưới 768px: chỉ cuộn ngang, bảng cuộn theo trang, tiêu đề không dính.
import type { HTMLAttributes, ReactNode } from 'react';

const FILL = 'md:min-h-90 md:flex-1 md:max-h-[max(22.5rem,calc(100dvh-10rem))] md:[contain:size]';
const BOUNDED = 'md:max-h-[max(22.5rem,calc(100dvh-14rem))]';

export function StickyTableFrame({ children, className = '', fill = false, ...rest }: { children: ReactNode; className?: string; fill?: boolean } & Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  return (
    <div data-table-frame {...(fill ? { 'data-fill': '' } : {})} className={`relative overflow-x-auto md:overflow-auto ${fill ? FILL : BOUNDED} ${className}`} {...rest}>
      {children}
    </div>
  );
}
