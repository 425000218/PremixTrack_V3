// Một khối của danh sách gập/mở ở chi tiết cặp (AC-POS-01.80, chủ dự án duyệt 30/11/2026, UI-5; thay các thẻ xếp chồng). Tiêu đề h3 chứa nút
// `aria-expanded`, kèm `summary` (tổng kg do server trả) đọc được cả khi đang đóng; `actions` đứng ngoài nút nên luôn bấm được.
// Thân chỉ ẩn (hidden) sau 200ms chuyển động, không tháo: lịch sử, ô lọc kho đi, thông báo bên trong giữ nguyên khi mở lại.
import { useId, type ReactNode } from 'react';
import { Icon } from '../layout/navIcons';
import { FOCUS_RING } from '../ui/styles';
import { useCollapseMotion } from '../ui/useCollapseMotion';

export interface FoldBlockProps {
  title: ReactNode;
  summary?: ReactNode;
  actions?: ReactNode;
  open: boolean;
  onToggle(): void;
  /** Đệm gọn ở khung trượt (AC-POS-01.29). */
  compact?: boolean;
  /** Thêm gọn dưới 640 px cho khối PO (AC-POS-01.33). */
  tight?: boolean;
  children: ReactNode;
}

export function FoldBlock({ title, summary, actions, open, onToggle, compact = false, tight = false, children }: FoldBlockProps) {
  const moving = useCollapseMotion(open);
  const bodyId = useId();
  return (
    <section className="border-b border-line">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h3 className="min-w-0 flex-auto">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            onClick={onToggle}
            className={`flex w-full items-center gap-2 rounded text-left text-sm font-bold text-fg hover:text-primary max-md:min-h-10 ${compact ? 'py-1.5' : 'py-2.5'} ${FOCUS_RING}`}
          >
            <Icon name="chevronDown" className={`size-4 shrink-0 text-fg-muted transition-transform duration-200 ease-out ${open ? '' : '-rotate-90'}`} />
            <span className="min-w-0">{title}</span>
            {summary && <span className="ml-auto pl-2 text-right text-xs font-normal tabular-nums text-fg-muted">{summary}</span>}
          </button>
        </h3>
        {/* Dưới 640 px nút thường xuống hàng: chừa đệm dưới để không dính đường kẻ ngăn khối. */}
        {actions && <div className="max-sm:pb-1.5">{actions}</div>}
      </div>
      {/* Đệm nằm ở lớp con trong cùng: đặt ở con trực tiếp của lưới thì khối đóng vẫn cao bằng phần đệm. `min-w-0`: không có nó thì bảng
          rộng bên trong đẩy cột lưới ra và khung trượt cuộn ngang ở 375 px, thay vì bảng tự cuộn trong vùng của nó. */}
      <div className="collapse-grid" data-collapsed={!open || undefined} data-moving={moving || undefined}>
        <div id={bodyId} className="min-w-0" hidden={!open && !moving}>
          <div className={`flex flex-col pt-1 ${compact ? 'gap-2 pb-3' : 'gap-3 pb-4'}${compact && tight ? ' max-sm:gap-1.5 max-sm:pb-2' : ''}`}>{children}</div>
        </div>
      </div>
    </section>
  );
}
