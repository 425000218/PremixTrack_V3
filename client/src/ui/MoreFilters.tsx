// Nút "Lọc thêm (n)" của thanh lọc (AC-POS-01.78, chủ dự án duyệt 30/11/2026, UI-5): gom các ô lọc ít dùng vào một khối gập/mở
// (`.collapse-grid`, 200ms), mặc định đóng; n = số bộ lọc trong khối đang bật, nên đóng khối vẫn biết danh sách đang bị lọc. Đặt làm con
// của FilterCard: từ 640px khối chiếm trọn một hàng dưới các ô lọc chính. Chỉ đổi chỗ đặt ô lọc, không đụng giá trị hay URL.
import { useId, useState, type ReactNode } from 'react';
import { Button } from './Button';
import { useCollapseMotion } from './useCollapseMotion';

export function MoreFilters({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const moving = useCollapseMotion(open);
  const panelId = useId();
  const closed = !open && !moving;
  return (
    <>
      <Button variant="ghost" size="sm" className="whitespace-nowrap max-sm:self-start" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
        {label}
      </Button>
      {/* Đóng hẳn thì nhấc khỏi dòng chảy (absolute) để không chiếm một khoảng gap trong thanh lọc; phần tử vẫn còn nên lần mở sau trượt được. */}
      <div className={`collapse-grid sm:basis-full ${closed ? 'invisible absolute h-0' : ''}`} data-collapsed={!open || undefined} data-moving={moving || undefined}>
        <div id={panelId} hidden={closed}>
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">{children}</div>
        </div>
      </div>
    </>
  );
}
