// Thanh cảnh báo "dữ liệu cũ" (BR-48).  `compact`: thấp hơn (đệm dọc nhỏ, chữ nhỏ) cho trang cần nhiều chỗ cho bảng (Vị thế). Chỉ hiển thị, không đổi mức tồn kho. Không có gì để báo (dữ liệu mới, chưa nạp lần nào,
// thiếu quyền, hoặc lỗi mạng) thì không vẽ gì: thanh này không được làm hỏng màn hình chứa nó.
// Dùng ở Bảng điều khiển (bước 7), bảng Vị thế và chi tiết cặp (bước 6).
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { ALERT_WARN } from '../ui/styles';
import { getDataFreshness, type DataFreshness } from './dataFreshnessApi';

export function StaleDataBanner({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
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
    <p role="status" className={compact ? `${ALERT_WARN} !py-1 text-xs` : ALERT_WARN}>
      <strong>{t.dataFreshness.staleTitle}</strong>{' '}
      {t.dataFreshness.staleBody(
        fmt.date(freshness.latestSnapshotDate, user?.timeZone ?? ''),
        fmt.int(freshness.ageDays),
        fmt.int(freshness.staleDataDays),
      )}
    </p>
  );
}
