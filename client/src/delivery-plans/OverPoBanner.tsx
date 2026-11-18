// Banner "Vượt PO còn lại" sau khi Lưu (US-SUP-06; BR-26c: chỉ cảnh báo). Server trả cảnh báo của CẢ tuần nên danh sách có thể dài: mặc định thu gọn thành tiêu đề + số lượng,
// mở ra là khung có chiều cao tối đa và cuộn riêng; cảnh báo của dòng vừa sửa xếp trước và có nhãn (planView.orderWarnings). Chỉ chữ qua t/fmt, không tính lại gì (G3).
import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { ALERT_WARN } from '../ui/styles';
import type { OrderedWarnings } from './planView';

export function OverPoBanner({ result, timeZone }: { result: OrderedWarnings; timeZone: string }) {
  const { t, fmt } = useI18n();
  const o = t.deliveryPlans.overPo;
  const [open, setOpen] = useState(false);
  const listId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const { items, editedCount } = result;
  const tons = (v: number) => fmt.dec(v, 3);

  // Lưu xong thì kéo banner vào vùng thấy được; scroll-margin chừa chỗ cho thanh lọc dính (không để thanh này che).
  useEffect(() => {
    if (result.items.length > 0) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  if (items.length === 0) return null;
  return (
    <div ref={ref} role="status" className={`${ALERT_WARN} scroll-mt-4 md:scroll-mt-[calc(var(--topbar-h)+10rem)]`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{o.summary(fmt.int(items.length))}</p>
          {editedCount > 0 && <p className="text-xs">{o.editedNote(fmt.int(editedCount))}</p>}
        </div>
        <Button aria-expanded={open} aria-controls={listId} onClick={() => setOpen((v) => !v)}>
          {open ? o.hide : o.show}
        </Button>
      </div>
      {open && (
        <ul id={listId} tabIndex={0} className="mt-2 max-h-48 list-disc overflow-y-auto pl-5 pr-2">
          {items.map(({ warning: w, edited }) => (
            <li key={`${w.factoryCode}|${w.materialCode}|${w.poNumber}`}>
              {edited && <span className="mr-1 rounded-chip bg-highlight px-1.5 py-0.5 text-xs font-semibold text-highlight-fg">{o.edited}</span>}
              {o.item({
                factory: w.factoryCode,
                material: w.materialCode,
                po: w.poNumber,
                date: fmt.date(w.snapshotDate, timeZone),
                planned: tons(w.plannedAfter),
                remaining: tons(w.remaining),
              })}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
