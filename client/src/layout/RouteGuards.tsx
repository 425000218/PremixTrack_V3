// Chặn route theo quyền ở giao diện (AC-T40.05): mở thẳng đường dẫn mà không có quyền → trang "không có quyền".
// Chỉ để báo rõ cho người dùng; API của màn hình vẫn bị server từ chối (403) nếu gọi thẳng.
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { Card } from '../ui/Card';
import { FOCUS_RING } from '../ui/styles';
import { PageHeader } from './PageHeader';

export function RequirePermission({ permission, children }: { permission: string; children: ReactNode }) {
  const { user } = useAuth();
  return can(user, permission) ? <>{children}</> : <ForbiddenPage />;
}

function MessagePage({ title, text }: { title: string; text: string }) {
  const { t } = useI18n();
  return (
    <section className="flex max-w-3xl flex-col gap-4">
      <PageHeader title={title} />
      <Card bodyClassName="flex flex-col items-start gap-3 p-5">
        <p className="text-sm text-fg-muted">{text}</p>
        <Link to="/" className={`inline-flex items-center rounded text-sm font-medium text-primary underline max-md:min-h-10 ${FOCUS_RING}`}>
          {t.layout.backHome}
        </Link>
      </Card>
    </section>
  );
}

export function ForbiddenPage() {
  const { t } = useI18n();
  return <MessagePage title={t.layout.forbidden.title} text={t.layout.forbidden.text} />;
}

export function NotFoundPage() {
  const { t } = useI18n();
  return <MessagePage title={t.layout.notFound.title} text={t.layout.notFound.text} />;
}
