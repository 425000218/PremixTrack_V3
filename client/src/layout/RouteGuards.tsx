// Chặn route theo quyền ở giao diện (AC-T40.05): mở thẳng đường dẫn mà không có quyền → trang "không có quyền".
// Chỉ để báo rõ cho người dùng; API của màn hình vẫn bị server từ chối (403) nếu gọi thẳng.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { CARD } from '../ui/styles';

export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { user } = useAuth();
  return can(user, permission) ? <>{children}</> : <ForbiddenPage />;
}

function MessagePage({ title, text }: { title: string; text: string }) {
  return (
    <section className={`${CARD} flex flex-col items-start gap-3 p-6`}>
      <h1 className="text-xl font-bold">{title}</h1>
      <p className="text-sm text-slate-600 dark:text-slate-300">{text}</p>
      <Link to="/" className="text-sm text-sky-700 underline dark:text-sky-400">
        Về trang chủ
      </Link>
    </section>
  );
}

export function ForbiddenPage() {
  return <MessagePage title="Không có quyền" text="Tài khoản của bạn không có quyền mở màn hình này. Liên hệ quản trị nếu cần." />;
}

export function NotFoundPage() {
  return <MessagePage title="Không tìm thấy trang" text="Đường dẫn không tồn tại." />;
}
