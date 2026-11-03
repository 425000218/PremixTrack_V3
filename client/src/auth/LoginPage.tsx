// Trang đăng nhập (User Flow 6.2). Sai tên / mật khẩu: server trả một thông báo chung; 429: bị chặn tạm.
import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { useI18n } from '../i18n';
import { BrandLogo } from '../layout/BrandLogo';
import { UtilityCluster } from '../layout/UtilityCluster';
import { useAuth } from './AuthProvider';

const INPUT =
  'w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-500/30 dark:border-slate-700 dark:bg-slate-900';

export function LoginPage() {
  const { login, notice } = useAuth();
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError(t.auth.login.required);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(username.trim(), password);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t.auth.login.failed);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center gap-6 px-4 py-12">
      <div className="fixed right-4 top-4">
        <UtilityCluster />
      </div>
      <header className="flex flex-col items-center gap-3 text-center">
        <BrandLogo variant="vertical" />
        <h1 className="text-2xl font-bold">{t.common.appName}</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.common.tagline}</p>
      </header>

      <form
        onSubmit={submit}
        noValidate
        className="flex flex-col gap-4 rounded border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
      >
        <h2 className="font-semibold">{t.auth.login.title}</h2>
        {notice && !error && (
          <p role="status" className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">
            {t.auth[notice]}
          </p>
        )}
        <label className="flex flex-col gap-1 text-sm">
          {t.auth.login.username}
          <input className={INPUT} autoComplete="username" autoFocus value={username} onChange={(e) => setUsername(e.target.value)} maxLength={50} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t.auth.login.password}
          <input className={INPUT} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-60"
        >
          {busy ? t.auth.login.busy : t.auth.login.submit}
        </button>
      </form>
    </main>
  );
}
