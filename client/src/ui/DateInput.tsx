// Ô ngày dùng chung (AC-ALL-04.9, chủ dự án yêu cầu 03/12/2026): luôn hiện dd/mm/yyyy ở cả VI và EN. Ô ngày gốc hiện theo ngôn ngữ TRÌNH DUYỆT
// (không ép được bằng `lang`) nên chữ do ô văn bản vẽ; ô ngày gốc ẩn chỉ để mở bộ chọn lịch. Giá trị vào, ra vẫn là ISO yyyy-mm-dd.
// Giữ cách cư xử của ô gốc: chữ không đọc được → giá trị ''; ngoài min/max vẫn trả giá trị nhưng ô báo lỗi và chặn gửi form.
import { CalendarDays } from 'lucide-react';
import { useEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { useI18n } from '../i18n';
import { dateRangeIssue, dmyToIso, isFullDmy, isoToDmy } from './dateText';
import { FOCUS_RING, INPUT } from './styles';

type NativeProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'className'>;

export interface DateInputProps extends NativeProps {
  /** ISO yyyy-mm-dd, '' khi để trống. */
  value: string;
  onChange(iso: string): void;
  min?: string;
  max?: string;
  /** Lớp của khung ngoài (bề rộng). */
  className?: string;
  inputClassName?: string;
}

export function DateInput({ value, onChange, min, max, className = '', inputClassName = '', disabled, readOnly, onBlur, onKeyDown, ...rest }: DateInputProps) {
  const { t } = useI18n();
  const msg = t.common.date;
  const textRef = useRef<HTMLInputElement>(null);
  const nativeRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(() => isoToDmy(value));
  const [badText, setBadText] = useState(false);
  /** Giá trị ô này vừa báo ra hoặc vừa nhận: `value` khác nó nghĩa là nơi gọi đổi, phải vẽ lại chữ. */
  const known = useRef(value);
  /** Số lần đã báo một ngày: để so lại ngay cả khi nơi gọi KHÔNG đổi `value` (bấm Hủy ở hộp hỏi, hoặc ngày cùng tuần). */
  const [sent, setSent] = useState(0);

  useEffect(() => {
    if (value === known.current) return;
    known.current = value;
    setText(isoToDmy(value));
    setBadText(false);
  }, [value, sent]);

  const issue = value ? dateRangeIssue(value, min, max) : null;
  const problem = badText ? msg.invalid : issue === 'min' ? msg.min(isoToDmy(min!)) : issue === 'max' ? msg.max(isoToDmy(max!)) : '';
  useEffect(() => textRef.current?.setCustomValidity(problem), [problem]);

  function emit(iso: string) {
    known.current = iso;
    if (iso === value) return;
    onChange(iso);
    if (iso) setSent((n) => n + 1);
  }

  /** Enter hoặc rời ô: áp chữ đang gõ. */
  function commit() {
    const iso = text.trim() === '' ? '' : dmyToIso(text);
    setBadText(iso === null);
    if (iso) setText(isoToDmy(iso));
    // Chưa gõ gì mới thì không báo (vd. ô đang hiện giá trị mặc định của báo cáo).
    if (text !== isoToDmy(value)) emit(iso ?? '');
  }

  function openPicker() {
    const native = nativeRef.current;
    if (!native) return;
    try {
      native.showPicker();
    } catch {
      // Trình duyệt không có showPicker (hoặc chặn): thử cách cũ; vẫn gõ tay được.
      native.focus();
      native.click();
    }
  }

  return (
    <span className={`relative block min-w-0 ${className}`}>
      <input
        {...rest}
        ref={textRef}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="dd/mm/yyyy"
        maxLength={10}
        size={12}
        title={problem || undefined}
        disabled={disabled}
        readOnly={readOnly}
        value={text}
        aria-invalid={badText || issue ? true : rest['aria-invalid']}
        className={`${INPUT} pr-9! tabular-nums max-md:pr-11! ${inputClassName}`}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          setBadText(false);
          const iso = isFullDmy(next) ? dmyToIso(next) : null;
          if (iso) emit(iso);
        }}
        onBlur={(e) => {
          commit();
          onBlur?.(e);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          onKeyDown?.(e);
        }}
      />
      <button
        type="button"
        aria-label={msg.pick}
        title={msg.pick}
        disabled={disabled || readOnly}
        onClick={openPicker}
        className={`absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-control text-fg-muted hover:text-primary disabled:cursor-not-allowed disabled:opacity-60 max-md:w-10 ${FOCUS_RING} focus-visible:-outline-offset-2`}
      >
        <CalendarDays aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4" />
      </button>
      {/* `form` trỏ tới id không tồn tại để ô ẩn không tham gia kiểm tra, gửi form. */}
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        form="date-input-picker"
        min={min}
        max={max}
        value={value}
        className="pointer-events-none absolute bottom-0 right-0 size-px opacity-0"
        onChange={(e) => {
          setText(isoToDmy(e.target.value));
          setBadText(false);
          emit(e.target.value);
        }}
      />
    </span>
  );
}
