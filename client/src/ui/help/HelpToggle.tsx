// "Gợi ý tự ẩn" dùng chung (UI-10, chủ dự án duyệt 01/12/2026, AC-ALL-07.22, .23): câu giải thích cách tính / cách dùng mặc định ẩn, bấm nút
// "ⓘ Cách tính" thì trượt ra ngay dưới (không popup che bảng). Cảnh báo, lỗi, dữ liệu cũ, từ chối quyền, trạng thái rỗng KHÔNG đưa vào đây.
// Ba cách dùng: `HelpToggle` (nút + khung xếp chồng); hoặc `useHelp` + `HelpButton` (đặt cạnh tiêu đề, trong hàng nút) + `HelpPanel` (đặt ngay dưới).
// Khung đóng mang `hidden` sau 200ms chuyển động nên không chiếm khoảng cách của khối cha và ra khỏi cây trợ năng; trượt mở nhờ
// `@starting-style` (index.css), tắt khi giảm chuyển động.
import { Info } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import { FOCUS_RING } from '../styles';
import { useCollapseMotion } from '../useCollapseMotion';
import { browserHelpStore, helpLines, readHelpOpen, writeHelpOpen } from './helpState';

/** Nhãn nút theo ngữ cảnh: công thức → "Cách tính"; ý nghĩa dữ liệu → "Giải thích"; thao tác → "Cách dùng". */
export type HelpKind = 'calc' | 'explain' | 'usage';

export interface HelpState {
  open: boolean;
  panelId: string;
  toggle(): void;
}

/** Trạng thái mở của một khối gợi ý, nhớ theo `topic` (mỗi trang, mỗi khối một tên). */
export function useHelp(topic: string): HelpState {
  const panelId = useId();
  const [state, setState] = useState(() => ({ topic, open: readHelpOpen(browserHelpStore(), topic) }));
  // Cùng một chỗ trên cây nhưng đổi topic (vd. đổi tab): đọc lại lựa chọn của topic mới.
  if (state.topic !== topic) setState({ topic, open: readHelpOpen(browserHelpStore(), topic) });
  const toggle = () => {
    const open = !state.open;
    writeHelpOpen(browserHelpStore(), topic, open);
    setState({ topic, open });
  };
  return { open: state.open, panelId, toggle };
}

export function HelpButton({ help, kind = 'explain', className = '' }: { help: HelpState; kind?: HelpKind; className?: string }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      aria-expanded={help.open}
      aria-controls={help.panelId}
      onClick={help.toggle}
      className={`inline-flex min-h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-control px-2 text-xs font-medium text-primary hover:bg-primary-tint max-md:min-h-10 ${help.open ? 'bg-primary-tint' : ''} ${FOCUS_RING} ${className}`}
    >
      <Info aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4 shrink-0" />
      {t.common.help[kind]}
    </button>
  );
}

/** Khung chữ: mỗi ý một dòng. Phần tử là chuỗi được tách theo câu; phần tử có định dạng (chữ đậm, liên kết) giữ nguyên một dòng. */
export function HelpPanel({ help, lines, className = '' }: { help: HelpState; lines: ReactNode[]; className?: string }) {
  const moving = useCollapseMotion(help.open);
  const items = lines.flatMap((line) => (typeof line === 'string' ? helpLines(line) : line ? [line] : []));
  return (
    <div
      id={help.panelId}
      className={`collapse-grid help-panel ${className}`}
      data-collapsed={!help.open || undefined}
      data-moving={moving || undefined}
      hidden={!help.open && !moving}
    >
      <div className="min-w-0">
        <ul className="flex flex-col gap-1 rounded-control border border-line bg-surface-muted px-3 py-2 text-xs leading-5 text-fg-muted [overflow-wrap:anywhere]">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/** Nút và khung xếp chồng, cho chỗ không có sẵn hàng tiêu đề hay hàng nút. */
export function HelpToggle({ topic, kind, lines, className = '' }: { topic: string; kind?: HelpKind; lines: ReactNode[]; className?: string }) {
  const help = useHelp(topic);
  return (
    <div className={`flex min-w-0 flex-col items-start ${className}`}>
      <HelpButton help={help} kind={kind} />
      <HelpPanel help={help} lines={lines} className="w-full" />
    </div>
  );
}
