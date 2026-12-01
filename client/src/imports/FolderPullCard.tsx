// B2 (AC-SUP-04.16, .23): khối "Nạp từ thư mục máy chủ" của tab Bộ ngày chốt. Chỉ chọn NGÀY trong danh sách server trả; không có ô nhập đường dẫn.
// Không tính gì: ngày chốt C do server trả ở bản xem trước.
// UI-8: nằm trong tab "Thư mục máy chủ" của khối "Nạp bộ mới" nên không còn khung và tiêu đề riêng (tên tab là tiêu đề).
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Field, Select } from '../ui/Field';
import { useImportFormat } from './importUi';
import type { FolderDate } from './importsApi';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

export function FolderPullCard({
  dates,
  value,
  onChange,
  busy,
  disabled,
  onPull,
}: {
  dates: FolderDate[] | null;
  value: string;
  onChange(v: string): void;
  busy: boolean;
  disabled: boolean;
  onPull(): void;
}) {
  const { t } = useI18n();
  const { date: fmtDate } = useImportFormat();
  const f = t.imports.daily.folder;
  const help = useHelp('imports.folder');
  if (dates === null) return null; // chưa biết (đang tải hoặc lỗi quyền, đọc đĩa): không chặn các cách nạp khác
  if (dates.length === 0) {
    return (
      <p className="rounded-card border border-dashed border-line px-3 py-2 text-xs text-fg-muted" data-testid="folder-empty">
        {f.empty}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2" data-testid="folder-pull">
      <div className="flex flex-wrap items-end gap-2">
        <Field label={f.dateLabel}>
          {(c) => (
            <Select {...c} className="w-auto max-w-full max-md:min-h-10" value={value} disabled={disabled} onChange={(ev) => onChange(ev.target.value)}>
              <option value="">{f.pick}</option>
              {dates.map((d) => (
                <option key={d.date} value={d.date}>
                  {f.option(fmtDate(d.date), d.folder, String(d.fileCount))}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Button variant="primary" disabled={disabled || value === ''} onClick={onPull} className="max-md:min-h-10">
          {busy ? f.pulling : f.pull}
        </Button>
        <HelpButton help={help} kind="usage" className="ml-auto" />
        <HelpPanel help={help} lines={[f.hint]} className="basis-full" />
      </div>
    </div>
  );
}
