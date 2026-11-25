// Vùng đầu trang cố định khi cuộn (AC-LAY-06.7, .9): bọc thanh lọc/tìm kiếm và hàng thẻ tóm tắt. Từ 768px bảng lấp phần màn hình còn lại nên thường trang không cuộn
// và vùng này luôn ở trên; khi phần phía trên bảng cao (Báo cáo R4) trang cuộn trong khung nội dung thì vùng này đứng yên ở mép trên, bảng cuộn tiếp bên dưới.
// Nền đặc cùng màu nền trang để chữ phía dưới không lộ. Vùng cao quá 40% khung nhìn (thanh lọc xuống nhiều dòng ở màn hẹp) thì KHÔNG dính (stickyLogic.canPinRegion),
// đo bằng ResizeObserver chứ không cố định số px. Vị trí dính lấy biến `--sticky-top` (AppLayout: 0 từ 768px vì thanh trên nằm ngoài khung cuộn; dưới 768px là chiều cao thanh trên).
import { useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { canPinRegion } from './stickyLogic';

export function StickyHeaderRegion({ children, className = '', regionRef }: { children: ReactNode; className?: string; regionRef?: Ref<HTMLDivElement> }) {
  const own = useRef<HTMLDivElement | null>(null);
  const [pinned, setPinned] = useState(true);

  useEffect(() => {
    const el = own.current;
    if (!el) return;
    const measure = () => setPinned(canPinRegion(el.offsetHeight, window.innerHeight));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);

  const setRefs = (node: HTMLDivElement | null) => {
    own.current = node;
    if (typeof regionRef === 'function') regionRef(node);
    else if (regionRef) regionRef.current = node;
  };

  return (
    <div
      ref={setRefs}
      data-sticky-region
      data-pinned={pinned ? 'true' : 'false'}
      className={`flex shrink-0 flex-col gap-2 bg-page pb-2 ${pinned ? 'sticky top-(--sticky-top) z-30' : ''} ${className}`}
    >
      {children}
    </div>
  );
}
