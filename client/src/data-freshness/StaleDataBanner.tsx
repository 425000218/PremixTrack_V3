// Thanh cảnh báo "dữ liệu cũ" (BR-48).  `compact`: thấp hơn (đệm dọc nhỏ, chữ nhỏ) cho trang cần nhiều chỗ cho bảng (Vị thế). Chỉ hiển thị, không đổi mức tồn kho. Không có gì để báo (dữ liệu mới, chưa nạp lần nào,
// thiếu quyền, hoặc lỗi mạng) thì không vẽ gì: thanh này không được làm hỏng màn hình chứa nó.
// BR-48 là bắt buộc nên thanh này GIỮ NGUYÊN ở các màn trên (AC-POS-02.1); thêm một mục trong chuông để người đang ở màn khác vẫn thấy (AC-LAY-06.19). Dùng ở Bảng điều khiển (bước 7), bảng Vị thế và chi tiết cặp (bước 6).
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { useNotify } from '../notifications/NotificationProvider';
import { ALERT_WARN } from '../ui/styles';
import { getDataFreshness, type DataFreshness } from './dataFreshnessApi';

const STALE_KEY = 'data:stale';

export function StaleDataBanner({ compact = false }: { compact?: boolean }) {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const [freshness, setFreshness] = useState<DataFreshness | null>(null);
  const notify = useNotify();
  const allowed = can(user, 'dashboard.view') || can(user, 'position.view');

  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    getDataFreshness(controller.signal)
      .then(setFreshness)
      .catch(() => setFreshness(null));
    return () => controller.abort();
  }, [allowed]);

  const stale = freshness?.isStale === true && freshness.latestSnapshotDate !== null && freshness.ageDays !== null ? freshness : null;
  const snapshotDate = stale?.latestSnapshotDate ?? null;
  const ageDays = stale?.ageDays ?? null;
  const staleDays = stale?.staleDataDays ?? null;
  const timeZone = user?.timeZone ?? '';
  // Cùng ngày chốt thì giữ trạng thái "đã xem"; ngày chốt đổi thì là cảnh báo mới. Không còn cũ (đã nạp mới) thì gỡ mục. Mục tồn tại qua các màn trong phiên.
  useEffect(() => {
    if (!allowed || freshness === null) return;
    if (snapshotDate === null || ageDays === null || staleDays === null) {
      notify.remove(STALE_KEY);
      return;
    }
    const date = fmt.date(snapshotDate, timeZone);
    const age = fmt.int(ageDays);
    const limit = fmt.int(staleDays);
    notify.upsert({
      key: STALE_KEY,
      level: 'warn',
      signature: snapshotDate,
      payload: { title: (m) => `${m.dataFreshness.staleTitle} ${m.dataFreshness.staleBody(date, age, limit)}`, source: (m) => m.layout.menu.dashboard },
    });
  }, [allowed, freshness, snapshotDate, ageDays, staleDays, timeZone, fmt, notify]);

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
