// Thẻ/khối phẳng (US-ALL-06, M3): viền `line`, không bóng. Tiêu đề dùng SectionTitle; `band` tô dải nền xanh nhạt (5%) cho phần đầu để phân khối.
import type { ReactNode } from 'react';
import { SectionTitle } from '../layout/SectionTitle';
import { CARD } from './styles';

export function Card({
  title,
  actions,
  band = false,
  headingAs = 'h2',
  className = '',
  bodyClassName = 'p-5',
  busy,
  compact = false,
  children,
}: {
  title?: ReactNode;
  /** Nút/điều khiển đặt bên phải tiêu đề. */
  actions?: ReactNode;
  band?: boolean;
  headingAs?: 'h1' | 'h2' | 'h3';
  className?: string;
  bodyClassName?: string;
  /** Đang tải: gắn aria-busy cho cả thẻ. */
  busy?: boolean;
  /** Đệm tiêu đề gọn (khung trượt, AC-POS-01.29); đệm thân do `bodyClassName` quyết định. */
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <section className={`${CARD} ${className}`} aria-busy={busy || undefined}>
      {(title || actions) && (
        <div className={`flex flex-wrap items-center justify-between gap-2 rounded-t-card ${compact ? 'px-3 py-1.5' : 'px-5 py-3'} ${band ? 'border-b border-line bg-primary-soft' : 'pb-0'}`}>
          {title ? <SectionTitle as={headingAs}>{title}</SectionTitle> : <span />}
          {actions}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
