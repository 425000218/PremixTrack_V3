// Trang đăng nhập (User Flow 6.2). Sai tên / mật khẩu: server trả một thông báo chung; 429: bị chặn tạm.
// Dùng Card/Field/Button của ui/ (M3): lỗi đăng nhập gắn vào ô mật khẩu (aria-invalid, aria-describedby, role=alert).
// Biểu tượng trong ô và nút mắt hiện/ẩn mật khẩu (AC-ALL-01.5, giống màn đăng nhập bản FE): đặt qua `leadingIcon`/`trailing` của Field.
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import { ApiError } from '../api/client';
import { useI18n } from '../i18n';
import { BrandLogo } from '../layout/BrandLogo';
import { UtilityCluster } from '../layout/UtilityCluster';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Input } from '../ui/Field';
import { ALERT_WARN, FOCUS_RING, TRANSITION } from '../ui/styles';
import { useAuth } from './AuthProvider';

/** id dòng lỗi chung: ô mật khẩu và ô tên đăng nhập (khi trống) cùng trỏ aria-describedby tới đây. */
const LOGIN_ERROR_ID = 'login-error';

export function LoginPage() {
  const { login, notice } = useAuth();
  const { t } = useI18n();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [missingUsername, setMissingUsername] = useState(false); // ô tên đăng nhập trống: gắn aria-invalid cho ô đó, thông báo chung vẫn nằm ở ô mật khẩu

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMissingUsername(!username.trim());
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
        <p className="text-sm text-fg-muted">{t.common.tagline}</p>
      </header>

      <Card title={t.auth.login.title} band>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {notice && !error && (
            <p role="status" className={ALERT_WARN}>
              {t.auth[notice]}
            </p>
          )}
          <Field label={t.auth.login.username} leadingIcon={<User strokeWidth={1.8} />}>
            {(c) => (
              <Input
                {...c}
                aria-invalid={missingUsername ? true : undefined}
                aria-describedby={missingUsername ? LOGIN_ERROR_ID : undefined}
                autoComplete="username"
                autoFocus
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value);
                  setMissingUsername(false);
                }}
                maxLength={50}
              />
            )}
          </Field>
          <Field
            label={t.auth.login.password}
            error={error}
            noteId={LOGIN_ERROR_ID}
            leadingIcon={<Lock strokeWidth={1.8} />}
            trailing={
              <button
                type="button"
                aria-label={showPassword ? t.auth.login.hidePassword : t.auth.login.showPassword}
                aria-pressed={showPassword}
                // Bấm chuột không lấy focus khỏi ô mật khẩu: gõ tiếp được ngay. Bàn phím vẫn Tab tới nút rồi Space/Enter.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setShowPassword((v) => !v)}
                className={`flex h-full w-10 items-center justify-center rounded-control text-fg-muted hover:text-fg max-md:min-h-10 ${TRANSITION} ${FOCUS_RING}`}
              >
                {showPassword ? <EyeOff aria-hidden="true" strokeWidth={1.8} className="size-4" /> : <Eye aria-hidden="true" strokeWidth={1.8} className="size-4" />}
              </button>
            }
          >
            {(c) => <Input {...c} type={showPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />}
          </Field>
          <Button type="submit" variant="primary" loading={busy} className="py-2">
            {!busy && <LogIn aria-hidden="true" strokeWidth={1.8} className="size-4 shrink-0" />}
            {busy ? t.auth.login.busy : t.auth.login.submit}
          </Button>
        </form>
      </Card>
    </main>
  );
}
