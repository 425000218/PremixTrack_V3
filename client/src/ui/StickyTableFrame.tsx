// Khung bảng có tiêu đề cột cố định khi cuộn trang (AC-LAY-08.3 → .5). Giữ khung `overflow-x-auto` (cuộn ngang bảng rộng, cột đầu ghim `sticky left`)
// nhưng `position: sticky` của <thead> KHÔNG ăn theo cửa sổ trong khung có overflow (khung thành vùng cuộn), nên tiêu đề được dịch bằng `translateY`
// theo vị trí bảng so với đường dính (mép dưới phần đầu cố định hoặc thanh trên). Cuộn ngang: tiêu đề nằm trong bảng nên đi cùng dữ liệu; ô giao
// tiêu đề × cột ghim giữ z cao nhất (DataTable: z-20). Chỉ một thanh cuộn dọc (của trang), không có vùng cuộn dọc lồng.
import { useEffect, useRef, type HTMLAttributes, type ReactNode, type RefObject } from 'react';
import { headOffset, stickyLine } from './stickyLogic';

/** Chiều cao thanh trên (0 khi toàn màn hình: thanh trên không có). Thanh trên dính ở top-0 nên đây cũng là mép dưới của nó. */
function topbarBottom(): number {
  const bar = document.querySelector<HTMLElement>('[data-app-topbar]');
  return bar ? bar.offsetHeight : 0;
}

export function useStickyTableHead(frame: RefObject<HTMLElement | null>, region?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const box = frame.current;
    if (!box) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const table = box.querySelector('table');
      const head = table?.querySelector('thead');
      if (!table || !head) return;
      const reg = region?.current;
      const pinned = !!reg && reg.dataset.pinned === 'true';
      const bar = topbarBottom();
      const line = stickyLine(bar, pinned ? reg.offsetHeight : 0, pinned);
      const offset = headOffset(table.getBoundingClientRect().top, line, table.offsetHeight, head.offsetHeight);
      // Dịch từng ô tiêu đề (<th>): Chrome không áp transform lên <thead>.
      const shift = offset > 0 ? `translateY(${offset}px)` : '';
      for (const th of head.querySelectorAll<HTMLElement>('th')) th.style.transform = shift;
      if (offset > 0) head.setAttribute('data-stuck', '');
      else head.removeAttribute('data-stuck');
      if (reg) {
        if (pinned && reg.getBoundingClientRect().top <= bar + 1 && window.scrollY > 0) reg.setAttribute('data-stuck', '');
        else reg.removeAttribute('data-stuck');
      }
    };
    const schedule = () => {
      if (raf === 0) raf = requestAnimationFrame(update);
    };
    // Cuộn: cập nhật ngay trong sự kiện (không đợi khung kế) để tiêu đề không trễ so với dòng dữ liệu; đổi kích thước thì gộp theo khung hình.
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', schedule);
    const ro = new ResizeObserver(schedule);
    ro.observe(box);
    const table = box.querySelector('table');
    if (table) ro.observe(table);
    if (region?.current) ro.observe(region.current);
    update();
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', schedule);
      ro.disconnect();
      if (raf !== 0) cancelAnimationFrame(raf);
      for (const th of box.querySelectorAll<HTMLElement>('thead th')) th.style.removeProperty('transform');
    };
  }, [frame, region]);
}

export function StickyTableFrame({ children, className = '', regionRef, ...rest }: { children: ReactNode; className?: string; regionRef?: RefObject<HTMLElement | null> } & Omit<HTMLAttributes<HTMLDivElement>, 'className' | 'children'>) {
  const frame = useRef<HTMLDivElement>(null);
  useStickyTableHead(frame, regionRef);
  return (
    <div ref={frame} className={`overflow-x-auto ${className}`} {...rest}>
      {children}
    </div>
  );
}
