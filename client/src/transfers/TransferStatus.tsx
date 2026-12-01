// Trạng thái TO ở danh sách và trang chi tiết (AC-LOC-04.6, chủ dự án duyệt 30/11/2026, UI-4): chip chữ dùng chung (ui/StatusChip) và
// vạch ba bước Tạo → Xuất → Nhận bên dưới. Bước đã xong tô đặc, một phần tô nửa, chưa tới chỉ có viền: phân biệt bằng hình, không chỉ bằng màu.
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';
import { StatusChip, type ChipTone } from '../ui/StatusChip';
import type { TransferDisplayStatus } from './transferApi';
import { transferSteps, type StepFill } from './transferSteps';

const TONE: Record<TransferDisplayStatus, ChipTone> = { NOT_SHIPPED: 'neutral', IN_TRANSIT: 'info', PARTIAL: 'warning', RECEIVED: 'success' };

const BAR: Record<StepFill, string> = {
  done: 'border-primary bg-primary',
  partial: 'border-primary bg-surface',
  todo: 'border-line-strong bg-surface',
};

function StepBar({ status }: { status: TransferDisplayStatus }) {
  const { t } = useI18n();
  const s = t.transfers.steps;
  const steps = transferSteps(status);
  const label = s.label(steps.map((fill, i) => `${s.names[i]} ${s.fill[fill]}`).join(', '));
  return (
    <span role="img" aria-label={label} title={label} className="inline-flex gap-0.5">
      {steps.map((fill, i) => (
        <span key={s.names[i]} aria-hidden="true" data-fill={fill} className={`flex h-1.5 w-5 overflow-hidden rounded-pill border ${BAR[fill]}`}>
          {fill === 'partial' && <span className="w-1/2 bg-primary" />}
        </span>
      ))}
    </span>
  );
}

/** `children`: nhãn phụ (cờ "Đi đường lâu") đứng cạnh vạch bước, hẹp thì xuống dòng, để cột trạng thái không rộng thêm. */
export function TransferStatus({ status, children }: { status: TransferDisplayStatus; children?: ReactNode }) {
  const { t } = useI18n();
  return (
    <span className="flex flex-col items-start gap-1">
      <StatusChip tone={TONE[status]}>{t.transfers.status[status]}</StatusChip>
      <span className="flex flex-wrap items-center gap-1.5">
        <StepBar status={status} />
        {children}
      </span>
    </span>
  );
}
