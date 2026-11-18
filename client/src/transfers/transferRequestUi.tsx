// Chip trạng thái đề nghị điều chuyển, dùng ở danh sách, panel chi tiết và mục "đang gửi" của chi tiết cặp. Màu chỉ qua token vai trò
// (cùng bộ với Đề nghị mua); chữ qua t (US-ALL-04).
import { useI18n } from '../i18n';
import type { TransferRequestStatus } from './transferRequestApi';

const STATUS_CLASS: Record<TransferRequestStatus, string> = {
  SENT: 'border border-primary/40 bg-primary-tint text-primary',
  MATCHED: 'border border-success/40 bg-success-soft text-success-soft-fg',
  EXPIRED: 'border border-warning/40 bg-warning-soft text-warning-soft-fg',
  CANCELLED: 'border border-line-strong bg-surface-muted text-fg',
};

export function StatusChip({ status }: { status: TransferRequestStatus }) {
  const { t } = useI18n();
  return <span className={`whitespace-nowrap rounded-chip px-2 py-0.5 text-xs ${STATUS_CLASS[status]}`}>{t.transferRequests.status[status] ?? status}</span>;
}
