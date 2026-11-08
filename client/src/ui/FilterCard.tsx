// Thẻ chứa thanh lọc gọn (AC-POS-01.13, AC-POS-01.15): một khung viền `line`; ô tìm kiếm luôn hiện. Từ 640px (`sm`) mọi ô lọc xếp một hàng wrap
// cạnh ô tìm. Dưới 640px các ô lọc nằm trong khối thu gọn: nút "Bộ lọc (n)" (n = số bộ lọc đang bật) bật/tắt khối, mặc định ĐÓNG để đầu bảng không bị đẩy ra
// khỏi màn hình đầu; nút có aria-expanded, aria-controls. Dùng chung cho các trang danh sách; hiện chỉ Vị thế áp dụng (prop `toolbarCard` của DataTable).
import { useId, useState, type ReactNode } from 'react';
import { CARD, FOCUS_RING } from './styles';

export function FilterCard({ search, toggleLabel, children }: { search: ReactNode; toggleLabel: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section className={`${CARD} flex flex-col gap-2 px-2 py-1.5 sm:flex-row sm:flex-wrap sm:items-end [&_label]:text-xs [&_input]:py-1.5 [&_select]:py-1.5 [&_select]:px-2`}>
      <div className="flex items-end gap-2 sm:contents">
        {search}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((o) => !o)}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded border border-primary bg-surface px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary-tint max-md:min-h-10 sm:hidden ${FOCUS_RING}`}
        >
          {toggleLabel}
          <span aria-hidden="true" className="text-xs">
            {open ? '▲' : '▼'}
          </span>
        </button>
      </div>
      <div id={panelId} className={`${open ? 'flex flex-col gap-2' : 'hidden'} sm:contents`}>
        {children}
      </div>
    </section>
  );
}
