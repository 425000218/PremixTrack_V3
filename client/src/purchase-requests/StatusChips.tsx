// Chip trạng thái của Đề nghị mua (AC-SUP-07.34, chủ dự án duyệt 30/11/2026, UI-4): đề nghị mua và dòng cần mua.
// Có `onChange` (người gọi đã kiểm quyền và trạng thái, statusChange.ts) → chip là NÚT có dấu ▾, mở hộp đổi trạng thái hiện có.
// Không có `onChange` → chỉ là nhãn để xem. Trạng thái luôn có chữ, không chỉ dựa vào màu (AC-ALL-06.18).
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { FOCUS_RING, TRANSITION } from '../ui/styles';
import type { NeedStatus } from './purchaseNeedApi';
import type { RequestStatus } from './purchaseRequestApi';

const REQUEST_CLASS: Record<RequestStatus, string> = {
  SENT: 'border border-primary/40 bg-primary-tint text-primary',
  MATCHED: 'border border-success/40 bg-success-soft text-success-soft-fg',
  EXPIRED: 'border border-warning/40 bg-warning-soft text-warning-soft-fg',
  CANCELLED: 'border border-line-strong bg-surface-muted text-fg',
};

const NEED_CLASS: Record<NeedStatus, string> = {
  WAITING: 'border border-warning/40 bg-warning-soft text-warning-soft-fg',
  CONVERTED: 'border border-success/40 bg-success-soft text-success-soft-fg',
  DROPPED: 'border border-line-strong bg-surface-muted text-fg',
};

const CHIP = 'inline-flex items-center gap-1 whitespace-nowrap rounded-chip px-2 py-0.5 text-xs';

function Chip({ colors, text, onChange }: { colors: string; text: string; onChange?: () => void }): ReactNode {
  const { t } = useI18n();
  if (!onChange) return <span className={`${CHIP} ${colors}`}>{text}</span>;
  const label = t.purchaseRequests.statusButton(text);
  // Vùng chạm ≥ 40px ở màn hẹp nằm ở nút (trong suốt); lề âm giữ chiều cao dòng bảng như cũ. Chip bên trong mới có màu.
  return (
    <button type="button" aria-label={label} title={label} aria-haspopup="dialog" onClick={onChange} className={`group inline-flex cursor-pointer items-center rounded-chip max-md:-my-2 max-md:min-h-10 ${FOCUS_RING}`}>
      <span className={`${CHIP} ${colors} font-medium shadow-card group-hover:border-current ${TRANSITION}`}>
        {text}
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-3 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </span>
    </button>
  );
}

export function RequestStatusChip({ status, onChange }: { status: RequestStatus; onChange?: () => void }) {
  const { t } = useI18n();
  return <Chip colors={REQUEST_CLASS[status]} text={t.purchaseRequests.requestStatus[status]} onChange={onChange} />;
}

export function NeedStatusChip({ status, onChange }: { status: NeedStatus; onChange?: () => void }) {
  const { t } = useI18n();
  return <Chip colors={NEED_CLASS[status]} text={t.purchaseRequests.needStatus[status]} onChange={onChange} />;
}
