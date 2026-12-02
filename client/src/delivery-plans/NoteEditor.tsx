// Ghi chú của một dòng lưới Kế hoạch giao, sửa tại chỗ (AC-DEL-03.29, chủ dự án yêu cầu 02/12/2026): bấm vào ghi chú (hoặc "+ Ghi chú" mờ khi dòng chưa có)
// → ô nhập tối đa NOTE_MAX ký tự; Enter hoặc rời ô = giữ vào NHÁP, Esc = hủy. Chưa ghi CSDL: ghi chú tính vào "n ô đã thay đổi" và đi cùng "Lưu kế hoạch".
// Người chỉ xem chỉ thấy chữ. Component không biết gì về quy tắc nghiệp vụ: chuẩn hóa (cắt khoảng trắng, rỗng → null) làm ở planView.ts.
import { Pencil } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { FOCUS_RING } from '../ui/styles';
import { NOTE_MAX } from './planView';

interface Props {
  note: string | null;
  editable: boolean;
  /** Ghi chú đã khác lúc tải (chưa lưu): tô nền vàng nhạt như ô số đã sửa. */
  edited: boolean;
  /** Chữ mờ khi dòng chưa có ghi chú ("+ Ghi chú"). */
  addLabel: string;
  editAria: string;
  inputAria: string;
  editedLabel: string;
  /** Chữ đứng trước ghi chú, chỉ hiện khi không đang sửa (ở cột hẹp dưới 1280px là số PO). */
  prefix?: ReactNode;
  onCommit: (value: string) => void;
}

export function NoteEditor({ note, editable, edited, addLabel, editAria, inputAria, editedLabel, prefix, onCommit }: Props) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const finished = useRef(false);
  const refocus = useRef(false);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [editing]);

  if (!editable) {
    return (
      <div className="flex min-w-0 items-center gap-1 text-xs text-fg-muted">
        {prefix}
        {note && (
          <span className="truncate" title={note}>
            {note}
          </span>
        )}
      </div>
    );
  }

  function finish(keep: boolean, byKey: boolean) {
    if (finished.current) return;
    finished.current = true;
    refocus.current = byKey;
    setEditing(false);
    if (keep) onCommit(text);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') {
      e.preventDefault();
      finish(true, true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation(); // Esc chỉ hủy ô ghi chú, không đóng hộp thoại hay thanh lọc bao quanh
      finish(false, true);
    }
  }

  if (editing) {
    return (
      <input
        autoFocus
        type="text"
        maxLength={NOTE_MAX}
        value={text}
        aria-label={inputAria}
        title={`${text.length}/${NOTE_MAX}`}
        className={`h-7 w-full min-w-0 rounded border border-line-strong bg-surface px-1.5 text-xs ${FOCUS_RING}`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => finish(true, false)}
      />
    );
  }

  return (
    <div className="flex min-w-0 items-center gap-1 text-xs text-fg-muted">
      {prefix}
      <button
        ref={button}
        type="button"
        aria-label={editAria}
        title={note ?? addLabel}
        onClick={() => {
          finished.current = false;
          setText(note ?? '');
          setEditing(true);
        }}
        className={`group/note flex min-w-0 flex-1 items-center gap-1 rounded px-0.5 text-left ${FOCUS_RING} ${edited ? 'bg-highlight/25' : ''}`}
      >
        {note ? (
          <>
            <span className="truncate">{note}</span>
            <Pencil aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-3 shrink-0 opacity-50" />
          </>
        ) : (
          // Mờ cho tới khi rê chuột hoặc focus; màn cảm ứng (không có hover) luôn hiện nhạt để còn thấy chỗ bấm.
          <span className="truncate italic opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-60">{addLabel}</span>
        )}
        {edited && <span className="sr-only">{editedLabel}</span>}
      </button>
    </div>
  );
}
