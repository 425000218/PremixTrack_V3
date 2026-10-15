// Khung giao diện bước 1 (F01a): chưa đăng nhập → trang đăng nhập; đã đăng nhập → thông tin của mình (GET /auth/me),
// đổi mật khẩu, đăng xuất, trạng thái hệ thống. Các màn hình nghiệp vụ thêm ở các bước sau.
import { useEffect, useState } from 'react';
import { ApiError } from './api/client';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { ChangePasswordDialog } from './auth/ChangePasswordDialog';
import { LoginPage } from './auth/LoginPage';
import { HealthCard, Row } from './health/HealthCard';

type Message = { kind: 'ok' | 'error'; text: string };

function HomePage() {
  const { user, logout, refresh } = useAuth();
  const [dialog, setDialog] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);

  // Đọc lại người dùng từ server khi mở trang (quyền, vai trò có thể vừa đổi — A6). 401 do AuthProvider xử lý.
  useEffect(() => {
    refresh().catch((err: unknown) => {
      if (err instanceof ApiError && err.status !== 401) setMessage({ kind: 'error', text: err.message });
    });
  }, [refresh]);

  if (!user) return null;
  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">PremixTrack</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {user.fullName} · {user.roleName}
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setDialog(true)}
            className="rounded border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Đổi mật khẩu
          </button>
          <button
            type="button"
            onClick={() => void logout()}
            className="rounded bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700 dark:bg-slate-200 dark:text-slate-900 dark:hover:bg-white"
          >
            Đăng xuất
          </button>
        </div>
      </header>

      {message && (
        <p
          role={message.kind === 'error' ? 'alert' : 'status'}
          className={`rounded px-3 py-2 text-sm ${
            message.kind === 'ok'
              ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
              : 'bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300'
          }`}
        >
          {message.text}
        </p>
      )}

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 font-semibold">Tài khoản của tôi</h2>
        <dl>
          <Row label="Tên đăng nhập">{user.username}</Row>
          <Row label="Email">{user.email ?? '—'}</Row>
          <Row label="Vai trò">
            {user.roleName} ({user.role})
          </Row>
          <Row label="Phạm vi nhà máy">
            {user.factoryScope === 'ALL' ? 'Mọi nhà máy' : `Nhà máy được gán: ${user.factoryIds.join(', ') || 'chưa có'}`}
          </Row>
          <Row label="Số quyền">{user.permissions.length}</Row>
          <Row label="Múi giờ">{user.timeZone}</Row>
        </dl>
      </section>

      <HealthCard />

      {dialog && (
        <ChangePasswordDialog
          onClose={() => setDialog(false)}
          onDone={(text) => {
            setDialog(false);
            setMessage({ kind: 'ok', text });
          }}
        />
      )}
    </main>
  );
}

function Shell() {
  const { user } = useAuth();
  return user ? <HomePage /> : <LoginPage />;
}

export function App() {
  return (
    <AuthProvider>
      <Shell />
    </AuthProvider>
  );
}
