// Ô nhập, ô chọn, vùng văn bản có nhãn + gợi ý + thông báo lỗi liên kết bằng aria (US-ALL-06, M3).
// `Field` cấp id cho nhãn (htmlFor), `aria-describedby` trỏ tới lỗi/gợi ý, `aria-invalid` khi có lỗi; ô nhập chỉ nhận các thuộc tính đó.
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { INPUT } from './styles';

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

export function Field({ label, error, hint, className = '', noteId: fixedNoteId, children }: { label: string; error?: string | null; hint?: string; className?: string; /** id cố định của dòng lỗi/gợi ý, để ô khác (vd. tên đăng nhập) cũng trỏ aria-describedby tới. */ noteId?: string; children(control: FieldControlProps): ReactNode }) {
  const id = useId();
  const noteId = fixedNoteId ?? `${id}-note`;
  const note = error || hint;
  return (
    <div className={`flex flex-col gap-1 text-sm ${className}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children({ id, 'aria-describedby': note ? noteId : undefined, 'aria-invalid': error ? true : undefined })}
      {note && (
        <p id={noteId} role={error ? 'alert' : undefined} className={error ? 'text-danger-soft-fg' : 'text-xs text-fg-muted'}>
          {note}
        </p>
      )}
    </div>
  );
}

export function Input({ className = '', ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${INPUT} ${className}`} {...rest} />;
}

export function Select({ className = '', ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${INPUT} ${className}`} {...rest} />;
}

export function Textarea({ className = '', rows = 3, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={`${INPUT} ${className}`} {...rest} />;
}
