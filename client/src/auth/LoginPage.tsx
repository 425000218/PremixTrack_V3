// Trang đăng nhập (User Flow 6.2). Sai tên / mật khẩu: server trả một thông báo chung; 429: bị chặn tạm.
// Dùng Card/Field/Button của ui/ (M3): lỗi đăng nhập gắn vào ô mật khẩu (aria-invalid, aria-describedby, role=alert).
// Biểu tượng trong ô và nút mắt hiện/ẩn mật khẩu (AC-ALL-01.5, giống màn đăng nhập bản FE): đặt qua `leadingIcon`/`trailing` của Field.
import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, LogIn, User } from 'lucide-react';
import { Factory, Gauge, TrendingUp } from 'lucide-react';
import { ApiError } from '../api/client';
import { useI18n } from '../i18n';
import { BrandLogo } from '../layout/BrandLogo';
import { UtilityCluster } from '../layout/UtilityCluster';
import { BRAND } from '../theme/brand.config';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Input } from '../ui/Field';
import { ALERT_WARN, FOCUS_RING, TRANSITION } from '../ui/styles';
import { useAuth } from './AuthProvider';

const HERO_ICONS = [Factory, TrendingUp, Gauge];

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
    <div className="min-h-screen lg:grid lg:grid-cols-12">
      <aside aria-labelledby="login-hero-title" className="hidden flex-col justify-center gap-8 px-12 py-12 lg:col-span-7 lg:flex xl:px-20 bg-login-hero">
        <img
          src={BRAND.logo.vertical.dark.src}
          width={BRAND.logo.vertical.dark.width}
          height={BRAND.logo.vertical.dark.height}
          alt={t.layout.logoAlt}
          decoding="async"
          className="h-auto w-44 max-w-full"
        />
        <div className="flex max-w-xl flex-col gap-3">
          <h2 id="login-hero-title" className="text-4xl font-bold leading-tight">
            {t.auth.login.hero.title}
          </h2>
          <p className="text-lg opacity-90">{t.auth.login.hero.intro}</p>
        </div>
        <ul className="m-0 grid max-w-2xl list-none grid-cols-3 gap-4 p-0">
          {t.auth.login.hero.stats.map((stat, i) => {
            const Icon = HERO_ICONS[i];
            return (
              <li key={stat.label} className="flex flex-col gap-1 rounded-card border border-current/25 bg-login-hero-tile p-4">
                <Icon aria-hidden="true" strokeWidth={1.8} className="size-5 opacity-80" />
                <span className="text-2xl font-bold">{stat.value}</span>
                <span className="text-sm opacity-85">{stat.label}</span>
              </li>
            );
          })}
        </ul>
      </aside>
      <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center gap-6 px-4 py-12 lg:col-span-5">
      <div className="fixed right-4 top-4">
        <UtilityCluster />
      </div>
      <header className="flex flex-col items-center gap-3 text-center">
        <span className="lg:hidden">
          <BrandLogo variant="vertical" />
        </span>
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
    </div>
  );
}
