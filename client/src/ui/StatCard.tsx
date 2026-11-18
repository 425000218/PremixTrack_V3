// Thẻ số liệu tổng quát (bản mẫu 18/11/2026, AC-ALL-06.29): ô biểu tượng tô nhạt + nhãn in hoa nhỏ + số lớn + dòng chú thích. Rê chuột nhấc 2px như mọi thẻ bấm được.
// Chỉ hiển thị số đã có từ API (không tính nghiệp vụ). Biểu tượng truyền vào từ lucide-react, luôn aria-hidden.
import type { LucideIcon } from 'lucide-react';
import { CARD, CARD_INTERACTIVE } from './styles';

export function StatCard({ icon: Glyph, label, value, hint }: { icon: LucideIcon; label: string; value: string; hint?: string }) {
  return (
    <div className={`${CARD} ${CARD_INTERACTIVE} flex items-center gap-3 p-4`}>
      <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-tint text-primary">
        <Glyph aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</p>
        <p className="text-xl font-bold tabular-nums leading-tight">{value}</p>
        {hint && <p className="truncate text-xs text-fg-muted">{hint}</p>}
      </div>
    </div>
  );
}
