// Thẻ/khối phẳng (US-ALL-06, M3): viền `line`, không bóng. Tiêu đề dùng SectionTitle; `band` tô dải nền xanh nhạt (5%) cho phần đầu để phân khối.
// `collapsible` (AC-ALL-06.34): nút ▾ cạnh tiêu đề thu gọn thân thẻ, khi thu gọn tiêu đề kèm dòng `summary` (vd. "So sánh 06/11 với 30/10") để vẫn biết
// khối đang đặt gì; mặc định mở, tự thu gọn khi vào toàn màn hình (useCollapsibleOpen) để bảng bên dưới có thêm chỗ. Thân thẻ chỉ ẩn (hidden), không tháo,
// nên trạng thái bên trong (biểu đồ, bảng) giữ nguyên khi mở lại. Gập/mở trượt 200ms bằng lưới 0fr ↔ 1fr (UI-1, AC-ALL-06.36), tắt khi giảm chuyển động.
// `band` (dải đầu nền xanh nhạt) mặc định TẮT; UI-1 (chủ dự án duyệt 30/11/2026) chốt chỉ bật khi trang có nhiều khối cần phân biệt; các màn rà lại ở UI-2 → UI-8.
import { useId, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { SectionTitle } from '../layout/SectionTitle';
import { useCollapsibleOpen } from '../layout/fullscreenContext';
import { Icon } from '../layout/navIcons';
import { CARD, FOCUS_RING } from './styles';
import { useCollapseMotion } from './useCollapseMotion';

export function Card({
  title,
  actions,
  band = false,
  headingAs = 'h2',
  className = '',
  bodyClassName = 'p-5',
  busy,
  compact = false,
  collapsible = false,
  defaultOpen = true,
  titleToggles = false,
  summary,
  open: openProp,
  onOpenChange,
  children,
}: {
  title?: ReactNode;
  /** Nút/điều khiển đặt bên phải tiêu đề (ẩn khi thẻ đang thu gọn). */
  actions?: ReactNode;
  band?: boolean;
  headingAs?: 'h1' | 'h2' | 'h3';
  className?: string;
  bodyClassName?: string;
  /** Đang tải: gắn aria-busy cho cả thẻ. */
  busy?: boolean;
  /** Đệm tiêu đề gọn (khung trượt, AC-POS-01.29); đệm thân do `bodyClassName` quyết định. */
  compact?: boolean;
  /** Cho thu gọn thân thẻ (AC-ALL-06.34). */
  collapsible?: boolean;
  /** false = thẻ thu gọn mỗi lần vào trang (AC-RPT-04.10); không nhớ trạng thái mở. */
  defaultOpen?: boolean;
  /** Bấm chuột vào tiêu đề hay dòng tóm tắt cũng gập/mở; bàn phím dùng nút ▾ (không thêm điểm Tab thứ hai). */
  titleToggles?: boolean;
  /** Dòng tóm tắt hiện cạnh tiêu đề khi thẻ đang thu gọn. */
  summary?: ReactNode;
  /** Điều khiển từ ngoài (trang cần biết thẻ đang mở, vd. ẩn ô số liệu bên cạnh); bỏ trống thì thẻ tự giữ trạng thái. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
}) {
  const [ownOpen, setOwnOpen] = useCollapsibleOpen(defaultOpen);
  const open = !collapsible || (openProp ?? ownOpen);
  const bodyId = useId();
  const toggle = () => {
    const next = !open;
    if (onOpenChange) onOpenChange(next);
    else setOwnOpen(next);
  };
  const titleClick = collapsible && titleToggles ? { onClick: toggle, className: 'cursor-pointer' } : undefined;
  return (
    <section className={`${CARD} ${className}`} aria-busy={busy || undefined}>
      {(title || actions || collapsible) && (
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-t-card ${compact ? 'px-3 py-1.5' : 'px-5 py-3'} ${band ? `border-line bg-primary-soft ${open ? 'border-b' : 'rounded-b-card'}` : open ? 'pb-0' : ''}`}>
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
            {collapsible && <CollapseButton open={open} title={typeof title === 'string' ? title : ''} controls={bodyId} onClick={toggle} />}
            {title ? (
              <div {...titleClick}>
                <SectionTitle as={headingAs}>{title}</SectionTitle>
              </div>
            ) : (
              <span />
            )}
            {!open && summary && (
              <span onClick={titleClick?.onClick} className={`min-w-0 text-xs text-fg-muted ${titleClick?.className ?? ''}`} data-card-summary>
                {summary}
              </span>
            )}
          </div>
          {open && actions}
        </div>
      )}
      {collapsible ? (
        <CollapseBody open={open} bodyId={bodyId} bodyClassName={bodyClassName}>
          {children}
        </CollapseBody>
      ) : (
        <div id={bodyId} className={bodyClassName}>
          {children}
        </div>
      )}
    </section>
  );
}

/** Thân thẻ thu gọn được: lưới `.collapse-grid` co/giãn 200ms (AC-ALL-06.36); hết chuyển động mới `hidden` (AC-ALL-06.34 giữ nguyên). */
function CollapseBody({ open, bodyId, bodyClassName, children }: { open: boolean; bodyId: string; bodyClassName: string; children: ReactNode }) {
  const moving = useCollapseMotion(open);
  return (
    <div className="collapse-grid" data-collapsed={!open || undefined} data-moving={moving || undefined}>
      <div id={bodyId} className={bodyClassName} hidden={!open && !moving}>
        {children}
      </div>
    </div>
  );
}

function CollapseButton({ open, title, controls, onClick }: { open: boolean; title: string; controls: string; onClick: () => void }) {
  const { t } = useI18n();
  const label = open ? t.layout.collapse.foldBlock(title) : t.layout.collapse.unfoldBlock(title);
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      aria-label={label}
      title={label}
      onClick={onClick}
      className={`inline-flex size-7 shrink-0 items-center justify-center rounded-control border border-line-strong bg-surface text-fg hover:bg-primary-tint hover:text-primary max-md:size-10 ${FOCUS_RING}`}
    >
      <Icon name="chevronDown" className={`size-4 transition-transform duration-200 ease-out ${open ? '' : '-rotate-90'}`} />
    </button>
  );
}
