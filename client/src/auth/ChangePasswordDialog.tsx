// Hộp đổi mật khẩu (F01a). Kiểm ở giao diện chỉ để báo sớm (≥ 8 ký tự, nhập lại khớp); server kiểm lại.
// Thành công: server thu hồi mọi token cũ và trả token mới (authApi.changePassword đã thay vào bộ nhớ).
// Khung, Esc đóng, giữ Tab trong hộp thoại: ui/Dialog (M3). Lỗi báo sớm gắn vào đúng ô (aria-describedby); lỗi từ server hiện chung cho cả form.
import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input } from '../ui/Field';
import { ALERT_ERROR } from '../ui/styles';
import { changePassword } from './authApi';

const MIN_PASSWORD_LENGTH = 8;

type FieldName = 'current' | 'next' | 'confirm' | 'form';

export function ChangePasswordDialog({ onClose, onDone }: { onClose(): void; onDone(message: string): void }) {
  const { t } = useI18n();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<{ field: FieldName; message: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!current) return setError({ field: 'current', message: t.auth.changePassword.requiredCurrent });
    if (next.length < MIN_PASSWORD_LENGTH) return setError({ field: 'next', message: t.auth.changePassword.tooShort(MIN_PASSWORD_LENGTH) });
    if (next !== confirm) return setError({ field: 'confirm', message: t.auth.changePassword.mismatch });
    setBusy(true);
    setError(null);
    try {
      onDone(await changePassword(current, next));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // AuthProvider đã đưa về trang đăng nhập
      setError({ field: 'form', message: err instanceof ApiError ? err.message : t.auth.changePassword.failed });
    } finally {
      setBusy(false);
    }
  }

  const errorOf = (field: FieldName) => (error?.field === field ? error.message : null);
  return (
    <Dialog title={t.auth.changePassword.title} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Field label={t.auth.changePassword.current} error={errorOf('current')}>
          {(c) => <Input {...c} type="password" autoComplete="current-password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />}
        </Field>
        <Field label={t.auth.changePassword.next(MIN_PASSWORD_LENGTH)} error={errorOf('next')}>
          {(c) => <Input {...c} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />}
        </Field>
        <Field label={t.auth.changePassword.confirm} error={errorOf('confirm')}>
          {(c) => <Input {...c} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}
        </Field>
        {error?.field === 'form' && (
          <p role="alert" className={ALERT_ERROR}>
            {error.message}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? t.auth.changePassword.busy : t.auth.changePassword.title}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
