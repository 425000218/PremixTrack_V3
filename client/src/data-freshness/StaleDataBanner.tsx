// Thanh cảnh báo "dữ liệu cũ" (BR-48). Chỉ hiển thị, không đổi mức tồn kho. Không có gì để báo (dữ liệu mới, chưa nạp lần nào,
// thiếu quyền, hoặc lỗi mạng) thì không vẽ gì: thanh này không được làm hỏng màn hình chứa nó.
// Dùng ở bảng Vị thế (bước 6) và chi tiết cặp; Bảng điều khiển sẽ dùng ở bước 7. Trang chủ tạm vẫn giữ một thanh.
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ALERT_WARN } from '../ui/styles';
import { getDataFreshness, type DataFreshness } from './dataFreshnessApi';

function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function StaleDataBanner() {
  const { user } = useAuth();
  const [freshness, setFreshness] = useState<DataFreshness | null>(null);
  const allowed = can(user, 'dashboard.view') || can(user, 'position.view');

  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    getDataFreshness(controller.signal)
      .then(setFreshness)
      .catch(() => setFreshness(null));
    return () => controller.abort();
  }, [allowed]);

  if (!freshness?.isStale || freshness.latestSnapshotDate === null || freshness.ageDays === null) return null;
  return (
    <p role="status" className={ALERT_WARN}>
      <strong>Dữ liệu cũ.</strong> Ngày chốt mới nhất đang có là {formatDate(freshness.latestSnapshotDate)}, cách hôm nay{' '}
      {freshness.ageDays} ngày (ngưỡng {freshness.staleDataDays} ngày). Số liệu bên dưới tính theo ngày chốt đó.
    </p>
  );
}
