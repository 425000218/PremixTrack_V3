// Thẻ chứa thanh lọc gọn (AC-POS-01.13): một khung viền `line`, các ô lọc xếp một hàng wrap, ô tìm kiếm co giãn; từ màn hẹp xếp dọc.
// Dùng chung cho các trang danh sách; hiện chỉ Vị thế áp dụng (qua prop `toolbarCard` của DataTable).
import type { ReactNode } from 'react';
import { CARD } from './styles';

export function FilterCard({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <section aria-label={label} className={`${CARD} flex flex-col gap-2 p-3 sm:flex-row sm:flex-wrap sm:items-end`}>
      {children}
    </section>
  );
}
