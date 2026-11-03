// Trang chủ tạm (bước 1–2): thông tin tài khoản của mình (GET /auth/me) và trạng thái hệ thống.
// Bảng điều khiển F05 thay trang này ở bước 7. Thanh "dữ liệu cũ" (BR-48) đặt ở đây tạm, sẽ chuyển sang Bảng điều khiển và bảng Vị thế.
import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { HealthCard, Row } from '../health/HealthCard';
import { useI18n } from '../i18n';
import { ALERT_ERROR, CARD } from '../ui/styles';
import { SectionTitle } from '../layout/SectionTitle';

export function HomePage() {
  const { user, refresh } = useAuth();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  // Đọc lại người dùng từ server khi mở trang (quyền, vai trò có thể vừa đổi — A6). 401 do AuthProvider xử lý.
  useEffect(() => {
    refresh().catch((err: unknown) => {
      if (err instanceof ApiError && err.status !== 401) setError(err.message);
    });
  }, [refresh]);

  if (!user) return null;
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <StaleDataBanner />
      {error && (
        <p role="alert" className={ALERT_ERROR}>
          {error}
        </p>
      )}
      <section className={`${CARD} p-5`}>
        <SectionTitle className="mb-3">{t.home.account}</SectionTitle>
        <dl>
          <Row label={t.home.username}>{user.username}</Row>
          <Row label={t.home.email}>{user.email ?? '—'}</Row>
          <Row label={t.home.role}>
            {user.roleName} ({user.role})
          </Row>
          <Row label={t.home.factoryScope}>
            {user.factoryScope === 'ALL' ? t.home.allFactories : t.home.assignedFactories(user.factoryIds.join(', ') || t.home.noneAssigned)}
          </Row>
          <Row label={t.home.permissionCount}>{user.permissions.length}</Row>
          <Row label={t.home.timeZone}>{user.timeZone}</Row>
        </dl>
      </section>
      <HealthCard />
    </div>
  );
}
