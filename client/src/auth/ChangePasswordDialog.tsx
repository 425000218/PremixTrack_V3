// Hộp đổi mật khẩu (F01a). Kiểm ở giao diện chỉ để báo sớm (≥ 8 ký tự, nhập lại khớp); server kiểm lại.
// Thành công: server thu hồi mọi token cũ và trả token mới (authApi.changePassword đã thay vào bộ nhớ).
import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { changePassword } from './authApi';

const MIN_PASSWORD_LENGTH = 8;
const INPUT =
  'w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 dark:border-slate-700 dark:bg-slate-950';

export function ChangePasswordDialog({ onClose, onDone }: { onClose(): void; onDone(message: string): void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!current) return setError('Nhập mật khẩu hiện tại');
    if (next.length < MIN_PASSWORD_LENGTH) return setError(`Mật khẩu mới tối thiểu ${MIN_PASSWORD_LENGTH} ký tự`);
    if (next !== confirm) return setError('Nhập lại mật khẩu mới không khớp');
    setBusy(true);
    setError(null);
    try {
      onDone(await changePassword(current, next));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return; // AuthProvider đã đưa về trang đăng nhập
      setError(err instanceof ApiError ? err.message : 'Không đổi được mật khẩu');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="change-password-title" className="fixed inset-0 z-10 flex items-center justify-center bg-black/40 px-4">
      <form
        onSubmit={submit}
        noValidate
        className="flex w-full max-w-sm flex-col gap-4 rounded-lg border border-slate-200 bg-white p-5 shadow-lg dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 id="change-password-title" className="font-semibold">
          Đổi mật khẩu
        </h2>
        <label className="flex flex-col gap-1 text-sm">
          Mật khẩu hiện tại
          <input className={INPUT} type="password" autoComplete="current-password" autoFocus value={current} onChange={(e) => setCurrent(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Mật khẩu mới (tối thiểu {MIN_PASSWORD_LENGTH} ký tự)
          <input className={INPUT} type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Nhập lại mật khẩu mới
          <input className={INPUT} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800">
            Hủy
          </button>
          <button type="submit" disabled={busy} className="rounded bg-sky-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60">
            {busy ? 'Đang lưu…' : 'Đổi mật khẩu'}
          </button>
        </div>
      </form>
    </div>
  );
}
