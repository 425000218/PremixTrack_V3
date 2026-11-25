// Thẻ "Ngày chốt" ở thanh trên (B6, AC-LAY-08.x): chip "Chốt: dd/MM/yyyy" có chấm màu theo độ mới (xanh thương hiệu = bình thường, vàng = dữ liệu cũ theo BR-48),
// bấm mở bảng liệt kê giờ nạp gần nhất của từng loại file (On Hand, Movement, PO Pending, PO Receipt, TO, Forecast). Mẫu bảng thả xuống như NotificationBell.
// Độ cũ do SERVER quyết (isStale/ageDays của GET /data-freshness, BR-48): giao diện không tính ngày (G3). Chỉ hiển thị, không đổi mức tồn kho (BR-10).
// Không có quyền xem (dashboard.view hoặc position.view) thì không vẽ chip, cũng không gọi API; lỗi mạng thì không vẽ gì (không làm hỏng thanh trên).
import { CalendarCheck } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { getDataFreshness, type DataFreshness, type FreshnessImportType } from '../data-freshness/dataFreshnessApi';
import { useI18n } from '../i18n';
import { FOCUS_RING } from '../ui/styles';

/** Tên riêng của file nguồn, giữ nguyên ở cả hai ngôn ngữ (cùng bảng của Bảng điều khiển). */
const IMPORT_LABEL: Record<FreshnessImportType, string> = {
  ONHAND: 'On Hand',
  MOVEMENT: 'Movement',
  PO_PENDING: 'PO Pending',
  POR: 'PO Receipt',
  TRANSFER: 'Transfer Order',
  FORECAST: 'Forecast',
};

type Tone = 'fresh' | 'stale' | 'empty';

const DOT: Record<Tone, string> = { fresh: 'bg-primary', stale: 'bg-highlight', empty: 'bg-line-strong' };

export function DataFreshnessChip() {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const f = t.layout.freshness;
  const allowed = can(user, 'dashboard.view') || can(user, 'position.view');
  const [data, setData] = useState<DataFreshness | null>(null);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

  // Tải khi vào app, và tải lại mỗi lần mở bảng để giờ nạp luôn mới (một request nhỏ, không polling).
  useEffect(() => {
    if (!allowed) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    getDataFreshness(controller.signal)
      .then(setData)
      .catch(() => undefined);
    return () => controller.abort();
  }, [allowed, open]);

  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!allowed || data === null) return null;

  const timeZone = user?.timeZone ?? '';
  const tone: Tone = !data.hasData || data.latestSnapshotDate === null ? 'empty' : data.isStale ? 'stale' : 'fresh';
  const dateText = data.latestSnapshotDate === null ? null : fmt.date(data.latestSnapshotDate, timeZone);
  const label = dateText === null ? f.chipEmpty : f.chip(dateText);
  const state =
    tone === 'empty' ? f.stateEmpty : tone === 'stale' && data.ageDays !== null ? f.stateStale(fmt.int(data.ageDays), fmt.int(data.staleDataDays)) : f.stateFresh;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        data-freshness-chip={tone}
        aria-label={dateText === null ? f.chipEmpty : f.chipAria(dateText, tone === 'stale')}
        title={state}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex h-10 shrink-0 items-center gap-2 rounded border border-line-strong px-2.5 text-sm font-medium text-fg hover:bg-surface-muted ${FOCUS_RING}`}
      >
        <span aria-hidden="true" data-freshness-dot={tone} className={`size-2.5 shrink-0 rounded-pill ${DOT[tone]}`} />
        <CalendarCheck className="size-4 sm:hidden" aria-hidden="true" />
        <span className="hidden whitespace-nowrap sm:inline">{label}</span>
      </button>
      {open && (
        <div
          id={panelId}
          ref={panelRef}
          tabIndex={-1}
          role="region"
          aria-label={f.panelTitle}
          className="z-40 flex max-h-[min(32rem,calc(100vh-5rem))] flex-col rounded-card border border-line-strong bg-surface shadow-lift outline-none max-md:fixed max-md:inset-x-3 max-md:top-(--topbar-h) md:absolute md:right-0 md:top-full md:mt-1 md:w-96"
        >
          <div className="border-b border-line px-3 py-2">
            <h2 className="text-sm font-semibold text-fg">{f.panelTitle}</h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-muted">
              <span aria-hidden="true" className={`size-2 shrink-0 rounded-pill ${DOT[tone]}`} />
              {state}
            </p>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs text-fg-muted">
                  <th scope="col" className="pb-1 pr-2 font-medium" />
                  <th scope="col" className="pb-1 pr-2 font-medium">
                    {f.snapshot}
                  </th>
                  <th scope="col" className="pb-1 text-right font-medium">
                    {f.importedAt}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.imports.map((row) => (
                  <tr key={row.batchType} data-freshness-row={row.batchType}>
                    <th scope="row" className="py-1.5 pr-2 font-medium text-fg">
                      {IMPORT_LABEL[row.batchType]}
                    </th>
                    <td className="py-1.5 pr-2 tabular-nums">{row.latestSnapshotDate ? fmt.date(row.latestSnapshotDate, timeZone) : '—'}</td>
                    <td className="py-1.5 text-right tabular-nums text-fg-muted">
                      {row.lastImportedAt ? fmt.dateTime(new Date(row.lastImportedAt), timeZone) : f.never}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-fg-muted">{f.forecastNote}</p>
          </div>
        </div>
      )}
    </div>
  );
}
