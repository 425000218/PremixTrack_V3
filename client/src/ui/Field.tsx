// Ô nhập, ô chọn, vùng văn bản có nhãn + gợi ý + thông báo lỗi liên kết bằng aria (US-ALL-06, M3).
// `Field` cấp id cho nhãn (htmlFor), `aria-describedby` trỏ tới lỗi/gợi ý, `aria-invalid` khi có lỗi; ô nhập chỉ nhận các thuộc tính đó.
import { cloneElement, useId, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { INPUT } from './styles';

export interface FieldControlProps {
  id: string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
}

/**
 * Ô có biểu tượng (AC-ALL-01.5): `leadingIcon` nằm trong ô bên trái (chỉ trang trí, không bấm được), `trailing` là nút nằm trong ô bên phải
 * (vd. nút mắt hiện/ẩn mật khẩu, cao bằng ô, rộng 40px). Lề trong của ô nhập tự nới để chữ không đè lên biểu tượng.
 */
export function Field({ label, error, hint, className = '', noteId: fixedNoteId, leadingIcon, trailing, children }: { label: string; error?: string | null; hint?: string; className?: string; /** id cố định của dòng lỗi/gợi ý, để ô khác (vd. tên đăng nhập) cũng trỏ aria-describedby tới. */ noteId?: string; /** Biểu tượng lucide-react đặt đầu ô; Field tự gắn aria-hidden. */ leadingIcon?: ReactNode; /** Nút đặt cuối ô (một `<button type="button">` có aria-label). */ trailing?: ReactNode; children(control: FieldControlProps): ReactNode }) {
  const id = useId();
  const noteId = fixedNoteId ?? `${id}-note`;
  const note = error || hint;
  const control = children({ id, 'aria-describedby': note ? noteId : undefined, 'aria-invalid': error ? true : undefined });
  return (
    <div className={`flex flex-col gap-1 text-sm ${className}`}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {leadingIcon || trailing ? (
        <div className={`relative ${leadingIcon ? '[&>input]:pl-9' : ''} ${trailing ? '[&>input]:pr-11' : ''}`}>
          {leadingIcon && (
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-fg-muted [&>svg]:size-4">
              {leadingIcon}
            </span>
          )}
          {control}
          {trailing && <div className="absolute inset-y-0 right-0 flex items-center">{trailing}</div>}
        </div>
      ) : (
        control
      )}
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

/**
 * Bọc MỘT ô nhập đã dựng sẵn bằng Field: nhãn htmlFor, gợi ý/lỗi liên kết aria-describedby, aria-invalid.
 * Dùng khi form có nhiều ô viết sẵn `<input className={INPUT} …/>`; ô mới nên dùng Field + Input/Select/Textarea ở trên.
 */
export function FieldBox({ label, hint, error, className, children }: { label: string; hint?: string; error?: string | null; className?: string; children: ReactElement<Partial<FieldControlProps>> }) {
  return (
    <Field label={label} hint={hint} error={error} className={className}>
      {(control) => cloneElement(children, { ...control, 'aria-invalid': control['aria-invalid'] ?? children.props['aria-invalid'] })}
    </Field>
  );
}
