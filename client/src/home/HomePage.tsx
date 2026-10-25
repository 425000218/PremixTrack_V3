// Trang chủ tạm (bước 1–2): thông tin tài khoản của mình (GET /auth/me) và trạng thái hệ thống.
// Bảng điều khiển F05 thay trang này ở bước 7. Thanh "dữ liệu cũ" (BR-48) đặt ở đây tạm, sẽ chuyển sang Bảng điều khiển và bảng Vị thế.
import { useEffect, useState } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { HealthCard, Row } from '../health/HealthCard';
import { ALERT_ERROR, CARD } from '../ui/styles';

export function HomePage() {
  const { user, refresh } = useAuth();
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
    </div>
  );
}
