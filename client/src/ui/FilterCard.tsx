// Thẻ chứa thanh lọc gọn (AC-POS-01.13, AC-POS-01.15): một khung viền `line`; ô tìm kiếm luôn hiện. Từ 640px (`sm`) mọi ô lọc xếp một hàng wrap
// cạnh ô tìm. Dưới 640px các ô lọc nằm trong khối thu gọn: nút "Bộ lọc (n)" (n = số bộ lọc đang bật) bật/tắt khối, mặc định ĐÓNG để đầu bảng không bị đẩy ra
// khỏi màn hình đầu; nút có aria-expanded, aria-controls. Dùng chung cho các trang danh sách; hiện chỉ Vị thế áp dụng (prop `toolbarCard` của DataTable).
import { useId, useState, type ReactNode } from 'react';
import { CARD, FOCUS_RING } from './styles';

// UI-9 (AC-ALL-07.18): lớp `filter-bar` (index.css) cho mọi ô, tab, nút trong thẻ cùng một chiều cao và mọi nhãn cùng một hàng nhãn.
export function FilterCard({
  leading,
  search,
  toggleLabel,
  children,
  actions,
  className = '',
  label,
}: {
  /** Điều khiển đứng đầu thanh (vd. tab chế độ xem của Kế hoạch giao): dưới 640px một hàng riêng, từ 640px cùng hàng với ô tìm. */
  leading?: ReactNode;
  search: ReactNode;
  toggleLabel: string;
  children: ReactNode;
  /** Nút hành động của trang (vd. Lưu): LUÔN hiện, kể cả khi khối lọc đóng ở màn hẹp; từ 640px dồn sang phải của hàng. */
  actions?: ReactNode;
  /** Lớp thêm cho khung ngoài (vd. dính đầu trang ở lưới Kế hoạch giao). */
  className?: string;
  /** Tên vùng cho trình đọc màn hình (aria-label của khung). */
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <section aria-label={label} className={`filter-bar ${CARD} flex flex-col gap-2 p-2 sm:flex-row sm:flex-wrap sm:items-end [&_label]:text-xs [&_input]:py-1.5 [&_select]:py-1.5 [&_select]:px-2 ${className}`}>
      {leading}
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
      {actions && <div className="flex flex-wrap items-end gap-2 sm:ml-auto">{actions}</div>}
    </section>
  );
}
