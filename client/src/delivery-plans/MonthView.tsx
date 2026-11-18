// Chế độ "Tháng" của Kế hoạch giao (US-DEL-03, AC-DEL-03.9, .10): lưới tháng, mỗi ngày tổng tấn và số chuyến của kế hoạch ĐÃ LƯU; bấm ngày mở tuần đó.
// Số liệu là tổng hiển thị (planCalendar.monthGrid), bậc đậm nhạt chỉ để nhìn và luôn kèm số bằng chữ (không chỉ dựa vào màu). Tuần tải lỗi: ô hiện "!" chứ không phải số 0.
// Không cuộn ngang: 7 cột `minmax(0,1fr)`, chữ trong ô co theo bề rộng (AC-DEL-03.12). Màu chỉ qua token.
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { FOCUS_RING } from '../ui/styles';
import type { MonthGrid } from './planCalendar';

// Năm bậc: nền là token `primary` với độ trong suốt tăng dần (không mã màu, không color-mix ngoài brand.css); số tấn luôn ghi bằng chữ trên mọi bậc.
const LEVEL = ['bg-surface', 'bg-primary/10', 'bg-primary/25', 'bg-primary/45', 'bg-primary text-primary-fg'] as const;

export interface MonthViewProps {
  ym: string;
  grid: MonthGrid;
  todayIso: string;
  loading: boolean;
  failedWeeks: number;
  onPickDay: (iso: string) => void;
  onReload: () => void;
}

export function MonthView({ ym, grid, todayIso, loading, failedWeeks, onPickDay, onReload }: MonthViewProps) {
  const { t, fmt } = useI18n();
  const c = t.deliveryPlans.calendar;
  const m = c.monthView;
  const weekdays = t.deliveryPlans.days;
  return (
    <div className="flex flex-col gap-3 p-3">
      {loading && (
        <p role="status" className="text-xs text-fg-muted">
          {m.loading}
        </p>
      )}
      {!loading && failedWeeks > 0 && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm text-danger-soft-fg">
          <span>{m.weekError}</span>
          <Button onClick={onReload}>{m.retry}</Button>
        </div>
      )}
      <div className="grid grid-cols-7 gap-1" role="group" aria-label={m.title(ym.slice(5, 7), ym.slice(0, 4))}>
        {weekdays.map((w) => (
          <div key={w} className="truncate py-1 text-center text-xs font-semibold uppercase text-fg-muted">
            {w}
          </div>
        ))}
        {Array.from({ length: grid.lead }, (_, i) => (
          <div key={`b${i}`} aria-hidden="true" />
        ))}
        {grid.cells.map((x) => {
          const label = `${String(x.day).padStart(2, '0')}/${ym.slice(5, 7)}`;
          return (
            <button
              key={x.iso}
              type="button"
              disabled={loading}
              aria-label={x.error ? m.dayErrorAria(label) : m.dayAria(label, fmt.dec(x.tons, 3), c.trips(fmt.int(x.trips)))}
              aria-current={x.iso === todayIso ? 'date' : undefined}
              onClick={() => onPickDay(x.iso)}
              className={`flex min-h-14 min-w-0 flex-col justify-between overflow-hidden rounded border p-1 text-left disabled:opacity-60 sm:min-h-20 sm:p-2 ${x.iso === todayIso ? 'border-primary' : 'border-line'} ${
                x.error ? 'bg-danger-soft text-danger-soft-fg' : LEVEL[x.level]
              } ${FOCUS_RING}`}
            >
              <span className="text-xs font-semibold">{x.day}</span>
              <span className="min-w-0">
                <span className="block truncate text-xs font-semibold tabular-nums sm:text-sm">{x.error ? '!' : x.tons > 0 ? `${fmt.dec(x.tons, 3)} ${c.tonUnit}` : '–'}</span>
                {x.trips > 0 && <span className="hidden truncate text-xs sm:block">{c.trips(fmt.int(x.trips))}</span>}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-fg-muted">
        <span>{m.less}</span>
        {LEVEL.slice(1).map((l, i) => (
          <i key={i} aria-hidden="true" className={`inline-block h-3 w-6 rounded-card border border-line ${l.replace(' text-primary-fg', '')}`} />
        ))}
        <span>{m.more}</span>
        <span className="ml-auto">{m.hint}</span>
      </div>
      <p className="text-xs text-fg-muted">{m.savedOnly}</p>
    </div>
  );
}
