// B3 (AC-SUP-04.8, .15): khối "Lấy từ ERP" của tab Bộ ngày chốt. Chỉ chọn NGÀY; địa chỉ ERP nằm ở server, giao diện không có ô nhập link.
// Không tính gì: ngày chốt C do server trả ở bản xem trước.
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Field, Input } from '../ui/Field';
import type { ErpStatus } from './importsApi';

export function ErpPullCard({
  status,
  dateValue,
  onDate,
  busy,
  disabled,
  onPull,
}: {
  status: ErpStatus | null;
  dateValue: string;
  onDate(v: string): void;
  busy: boolean;
  disabled: boolean;
  onPull(): void;
}) {
  const { t } = useI18n();
  const e = t.imports.daily.erp;
  if (!status) return null; // chưa biết trạng thái (đang tải hoặc lỗi): không chặn nạp bằng file
  if (!status.configured) {
    return (
      <p className="rounded border border-dashed border-line px-3 py-2 text-xs text-fg-muted" data-testid="erp-not-configured">
        {e.notConfigured}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2 rounded border border-line bg-surface p-3 max-md:p-2" data-testid="erp-pull">
      <p className="text-sm font-semibold">{e.title}</p>
      <p className="text-xs text-fg-muted">{e.hint(status.host ?? '')}</p>
      {status.reachable === false && (
        <p role="status" className="text-xs text-fg-muted">
          {e.unreachable(status.host ?? '')}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Field label={e.dateLabel}>
          {(c) => <Input {...c} type="date" className="w-auto max-md:min-h-10" value={dateValue} disabled={disabled} onChange={(ev) => onDate(ev.target.value)} />}
        </Field>
        <Button variant="primary" disabled={disabled || dateValue === ''} onClick={onPull} className="max-md:min-h-10">
          {busy ? e.pulling : e.pull}
        </Button>
      </div>
    </div>
  );
}
