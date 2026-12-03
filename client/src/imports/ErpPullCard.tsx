// B3 (AC-SUP-04.8, .15): khối "Lấy từ ERP" của tab Bộ ngày chốt. Chỉ chọn NGÀY; địa chỉ ERP nằm ở server, giao diện không có ô nhập link.
// Không tính gì: ngày chốt C do server trả ở bản xem trước.
// UI-8: nằm trong tab "Lấy từ ERP" của khối "Nạp bộ mới" nên không còn khung và tiêu đề riêng (tên tab là tiêu đề).
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Field, Select } from '../ui/Field';
import type { ErpStatus } from './importsApi';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';
import { DateInput } from '../ui/DateInput';

export function ErpPullCard({
  status,
  sourceId,
  onSource,
  dateValue,
  onDate,
  busy,
  disabled,
  onPull,
}: {
  status: ErpStatus | null;
  /** Mã nguồn đang chọn ('' = nguồn mặc định). */
  sourceId: string;
  onSource(id: string): void;
  dateValue: string;
  onDate(v: string): void;
  busy: boolean;
  disabled: boolean;
  onPull(): void;
}) {
  const { t } = useI18n();
  const e = t.imports.daily.erp;
  const help = useHelp('imports.erp');
  if (!status) return null; // chưa biết trạng thái (đang tải hoặc lỗi): không chặn nạp bằng file
  if (!status.configured) {
    return (
      <p className="rounded-card border border-dashed border-line px-3 py-2 text-xs text-fg-muted" data-testid="erp-not-configured">
        {e.notConfigured}
      </p>
    );
  }
  const current = status.sources.find((x) => x.id === sourceId) ?? status.sources.find((x) => x.id === status.defaultSourceId) ?? status.sources[0];
  const host = current?.host ?? '';
  return (
    <div className="flex flex-col gap-2" data-testid="erp-pull">
      {status.sources.length >= 2 ? (
        <Field label={e.sourceLabel}>
          {(c) => (
            <Select {...c} className="w-auto max-w-full max-md:min-h-10" value={current?.id ?? ''} disabled={disabled} onChange={(ev) => onSource(ev.target.value)}>
              {status.sources.map((x) => (
                <option key={x.id} value={x.id}>
                  {e.sourceOption(x.label, x.host ?? '')}
                  {x.reachable ? '' : ` — ${e.sourceDown}`}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ) : (
        current && <p className="text-xs font-medium">{e.sourceLine(current.label, host)}</p>
      )}
      {current && !current.reachable && (
        <p role="status" className="text-xs text-fg-muted">
          {e.unreachable(host)}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <Field label={e.dateLabel}>
          {(c) => <DateInput {...c} className="w-auto max-md:min-h-10" value={dateValue} disabled={disabled} onChange={(value) => onDate(value)} />}
        </Field>
        <Button variant="primary" disabled={disabled || dateValue === ''} onClick={onPull} className="max-md:min-h-10">
          {busy ? e.pulling : e.pull}
        </Button>
        <HelpButton help={help} kind="usage" className="ml-auto" />
        <HelpPanel help={help} lines={[e.hint(host)]} className="basis-full" />
      </div>
    </div>
  );
}
