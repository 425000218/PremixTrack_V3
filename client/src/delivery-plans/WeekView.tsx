// Chế độ "Tuần" của Kế hoạch giao (US-DEL-03, AC-DEL-03.1 → .7): 7 cột ngày, thẻ chuyến gom theo NCC, kéo thẻ sang cột khác để dời ngày (chỉ khi được sửa).
// Kéo thả HTML5 gốc (draggable, onDragStart, onDrop), không thư viện; cảm ứng và bàn phím dùng "Dời sang ngày…" trong hộp chi tiết (TripDialog, WCAG 2.5.7).
// Chuyến và trạng thái lấy từ `tripsFromDraft` / `tripStatus` (planTrips.ts); ở đây không tính lại gì (G3). Màu, bo viền chỉ qua token.
// Không cuộn ngang (AC-DEL-03.12): số cột tự co theo bề rộng của VÙNG này (container query), từ 1 cột dọc (điện thoại) tới 7 cột.
import { useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { StatusChip, type ChipTone } from '../ui/StatusChip';
import { SupplierLabel } from '../ui/SupplierLabel';
import { FOCUS_RING } from '../ui/styles';
import { dayCounts, groupDay } from './planCalendar';
import type { Trip, TripStatus } from './planTrips';

export const STATUS_TONE: Record<TripStatus, ChipTone> = { draft: 'neutral', planned: 'info', done: 'success', partial: 'warning', late: 'danger' };
export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const ORDER: TripStatus[] = ['planned', 'done', 'partial', 'late', 'draft'];

export interface WeekViewProps {
  trips: Trip[];
  days: string[];
  todayIso: string;
  canEdit: boolean;
  /** Đang lọc đúng một NCC → ẩn tiêu đề nhóm NCC (trùng bộ lọc). */
  hideSupplier: boolean;
  onOpen: (trip: Trip) => void;
  onMove: (lineKey: string, from: number, to: number) => void;
}

export function WeekView({ trips, days, todayIso, canEdit, hideSupplier, onOpen, onMove }: WeekViewProps) {
  const { t, fmt } = useI18n();
  const c = t.deliveryPlans.calendar;
  const weekdays = t.deliveryPlans.weekdaysLong;
  const drag = useRef<{ lineKey: string; day: number } | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const counts = dayCounts(trips);

  return (
    <div className="flex flex-col gap-3 p-3">
      <div className="@container">
        <div className="grid grid-cols-1 gap-2 @min-[520px]:grid-cols-2 @min-[760px]:grid-cols-4 @min-[1100px]:grid-cols-7">
          {days.map((iso, d) => {
            const isToday = iso === todayIso;
            const groups = groupDay(trips, d);
            const sunday = d === 6;
            return (
              <section
                key={iso}
                aria-label={c.dayAria(weekdays[d], dm(iso))}
                data-day={d}
                className={`flex min-w-0 flex-col rounded border ${
                  over === d ? 'border-primary bg-primary-tint' : isToday ? 'border-primary bg-surface-raised' : sunday ? 'border-line bg-surface-muted' : 'border-line bg-surface-raised'
                }`}
                onDragOver={(e) => {
                  if (!drag.current || !canEdit) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setOver(d);
                }}
                onDragLeave={() => setOver((cur) => (cur === d ? null : cur))}
                onDrop={(e) => {
                  e.preventDefault();
                  setOver(null);
                  const from = drag.current;
                  drag.current = null;
                  if (from && canEdit && from.day !== d) onMove(from.lineKey, from.day, d);
                }}
              >
                <header className={`border-b px-2 py-2 ${isToday ? 'border-primary' : 'border-line'}`}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-fg-muted">
                      {weekdays[d]}
                      {isToday && <span className="ml-1 rounded bg-primary px-1 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-primary-fg">{c.today}</span>}
                    </span>
                    <span className={`shrink-0 text-lg font-semibold tabular-nums ${isToday ? 'text-primary' : ''}`}>{dm(iso)}</span>
                  </div>
                  {counts.count[d] > 0 && (
                    <p className="mt-1 flex items-baseline justify-between gap-2 text-xs text-fg-muted">
                      <span>{c.trips(fmt.int(counts.count[d]))}</span>
                      <b className="font-semibold tabular-nums text-fg">
                        {fmt.dec(counts.tons[d], 3)} {c.tonUnit}
                      </b>
                    </p>
                  )}
                  {sunday && counts.count[d] === 0 && <p className="mt-1 text-xs text-fg-muted">{c.sunday}</p>}
                </header>
                <div className="flex min-h-12 flex-1 flex-col gap-2 p-2">
                  {groups.map((g) => (
                    <div key={g.supplierCode} className="flex min-w-0 flex-col gap-1">
                      {!hideSupplier && (
                        <div className="flex items-baseline justify-between gap-2 rounded-chip bg-primary-soft px-2 py-1 text-xs font-semibold text-primary">
                          <span className="min-w-0 truncate" title={`${g.supplierCode} · ${g.supplierName}`}>
                            <SupplierLabel name={g.supplierName || g.supplierCode} shortName={g.supplierShortName} />
                          </span>
                          <span className="shrink-0 tabular-nums">{fmt.dec(g.tons, 3)}</span>
                        </div>
                      )}
                      {g.trips.map((trip) => (
                        <TripCard key={`${trip.lineKey}|${trip.day}`} trip={trip} canEdit={canEdit} onOpen={onOpen} onDragStart={() => (drag.current = { lineKey: trip.lineKey, day: trip.day })} onDragEnd={() => ((drag.current = null), setOver(null))} />
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </div>

      {trips.length === 0 && <p className="text-sm text-fg-muted">{c.emptyWeek}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-fg-muted">
        <span>{c.legend}:</span>
        {ORDER.map((s) => (
          <StatusChip key={s} tone={STATUS_TONE[s]}>
            {c.status[s]}
          </StatusChip>
        ))}
      </div>
      <p className="text-xs text-fg-muted">{canEdit ? c.dragHint : c.readOnlyHint}</p>
    </div>
  );
}

function TripCard({ trip, canEdit, onOpen, onDragStart, onDragEnd }: { trip: Trip; canEdit: boolean; onOpen: (t: Trip) => void; onDragStart: () => void; onDragEnd: () => void }) {
  const { t, fmt } = useI18n();
  const c = t.deliveryPlans.calendar;
  const tons = fmt.dec(trip.tons, 3);
  const status = c.status[trip.status];
  return (
    <button
      type="button"
      draggable={canEdit}
      data-card={`${trip.lineKey}|${trip.day}`}
      aria-label={c.cardAria(`${trip.materialCode} ${trip.materialName}`, trip.factoryCode, tons, status)}
      title={`${trip.materialCode} · ${trip.materialName}`}
      className={`block w-full min-w-0 rounded border bg-surface p-2 text-left text-fg hover:bg-primary-tint max-md:min-h-10 ${trip.status === 'draft' ? 'border-dashed border-line-strong' : 'border-line'} ${
        canEdit ? 'cursor-grab active:cursor-grabbing' : ''
      } ${FOCUS_RING}`}
      onDragStart={(e) => {
        onDragStart();
        e.dataTransfer.effectAllowed = 'move';
        try {
          e.dataTransfer.setData('text/plain', trip.lineKey);
        } catch {
          /* một số trình duyệt chặn setData; kéo vẫn chạy nhờ ref */
        }
      }}
      onDragEnd={onDragEnd}
      onClick={() => onOpen(trip)}
    >
      <span className="line-clamp-2 break-words text-xs">
        <b className="font-semibold">{trip.materialCode}</b> <span className="text-fg-muted">{trip.materialName}</span>
      </span>
      <span className="mt-1 flex items-baseline justify-between gap-2">
        <span className="min-w-0 truncate text-xs text-fg-muted" title={`${trip.factoryCode} · ${trip.poNumber ?? c.noPo}`}>
          {trip.factoryCode} · {trip.poNumber ?? c.noPo}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{tons}</span>
      </span>
      <StatusChip tone={STATUS_TONE[trip.status]} className="mt-1 max-w-full">
        <span className="truncate">{status}</span>
      </StatusChip>
    </button>
  );
}
