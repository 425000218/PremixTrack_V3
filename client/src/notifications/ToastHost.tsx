// Nơi vẽ thông báo nổi (AC-LAY-06.13 → .15): góc dưới phải, trên mọi lớp (z-70, cao hơn hộp thoại z-60).
// Chừa lề phải 3,5rem để không che hai nút nổi về đầu/cuối trang (ScrollJumpButtons, sát mép phải, rộng ≤ 40px).
// success, info, warn: role="status" (đọc lịch sự); error: role="alert" (đọc ngay). Rê chuột hoặc focus thì giữ lại (không tự tắt); warn, error không tự tắt.
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { FOCUS_RING } from '../ui/styles';
import type { Text, ToastPayload } from './NotificationProvider';
import type { ToastItem, ToastKind } from './toastQueue';

const STYLE: Record<ToastKind, { box: string; icon: ReactNode }> = {
  success: { box: 'border-success bg-success-soft text-success-soft-fg', icon: <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> },
  info: { box: 'border-info bg-info-soft text-info-soft-fg', icon: <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> },
  warn: { box: 'border-warning bg-warning-soft text-warning-soft-fg', icon: <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> },
  error: { box: 'border-danger bg-danger-soft text-danger-soft-fg', icon: <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> },
};

export function ToastHost({ toasts, held, onDismiss }: { toasts: ToastItem<ToastPayload>[]; held: Set<number>; onDismiss: (id: number) => void }) {
  const { t } = useI18n();
  const text = (x: Text) => (typeof x === 'function' ? x(t) : x);
  if (toasts.length === 0) return null;
  return (
    <div data-toast-host className="pointer-events-none fixed bottom-4 left-4 right-14 z-70 flex flex-col items-end gap-2 sm:left-auto sm:w-96">
      {toasts.map((x) => (
        <div
          key={x.id}
          role={x.kind === 'error' ? 'alert' : 'status'}
          aria-live={x.kind === 'error' ? 'assertive' : 'polite'}
          data-toast-kind={x.kind}
          className={`toast-in pointer-events-auto flex w-full items-start gap-2 rounded-card border border-l-4 p-3 text-sm shadow-lift ${STYLE[x.kind].box}`}
          onMouseEnter={() => held.add(x.id)}
          onMouseLeave={() => held.delete(x.id)}
          onFocus={() => held.add(x.id)}
          onBlur={() => held.delete(x.id)}
        >
          {STYLE[x.kind].icon}
          <div className="min-w-0 flex-1">
            <p className="whitespace-pre-line break-words">{text(x.payload.text)}</p>
            {x.payload.action && (
              <button
                type="button"
                onClick={x.payload.action.onClick}
                className={`mt-1.5 rounded-control border border-current px-2 py-0.5 text-xs font-semibold hover:bg-surface/50 ${FOCUS_RING}`}
              >
                {text(x.payload.action.label)}
              </button>
            )}
          </div>
          <button type="button" aria-label={t.common.close} title={t.common.close} onClick={() => onDismiss(x.id)} className={`-m-1 shrink-0 rounded-control p-1 hover:bg-surface/50 ${FOCUS_RING}`}>
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}
