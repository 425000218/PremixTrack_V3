// Chế độ "Tuần" của Kế hoạch giao (US-DEL-03, AC-DEL-03.1 → .7, .17): 7 cột ngày, thẻ chuyến gom theo NCC, kéo thẻ sang cột khác để dời ngày (chỉ khi được sửa).
// Kéo thả HTML5 gốc (draggable, onDragStart, onDrop), không thư viện; cảm ứng và bàn phím dùng "Dời sang ngày…" trong hộp chi tiết (TripDialog, WCAG 2.5.7).
// Chuyến và trạng thái lấy từ `tripsFromDraft` / `tripStatus` (planTrips.ts); ở đây không tính lại gì (G3). Màu, bo viền chỉ qua token.
// Không cuộn ngang (AC-DEL-03.12): số cột tự co theo bề rộng của VÙNG này (container query), từ 1 cột dọc (điện thoại) tới 7 cột.
// 30/11/2026 (AC-DEL-03.17, chủ dự án yêu cầu): ngày đã qua tô nhạt bằng --danger-soft, thẻ không còn chip "Trễ", thẻ gọn ba dòng
// (mã NL + tấn; tên NL; chip nhà máy + PO hoặc "PO bổ sung sau"); chỉ trạng thái cần để ý (Nháp, Đủ, Một phần) có nhãn nhỏ.
import { AlertTriangle } from 'lucide-react';
import { useRef, useState } from 'react';
import { useI18n } from '../i18n';
import { StatusChip, type ChipTone } from '../ui/StatusChip';
import { SupplierLabel } from '../ui/SupplierLabel';
import { FOCUS_RING } from '../ui/styles';
import { dayCounts, groupDay, isPastDay, poLabel } from './planCalendar';
import type { Trip, TripStatus } from './planTrips';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

export const STATUS_TONE: Record<TripStatus, ChipTone> = { draft: 'neutral', planned: 'info', done: 'success', partial: 'warning', late: 'danger' };
export const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
/** Trạng thái có nhãn nhỏ trên thẻ và trong chú giải. "Dự kiến" là mặc định (không nhãn); "Trễ" bỏ theo AC-DEL-03.17 (màu ngày đã qua thay thế). */
const TAGGED: TripStatus[] = ['draft', 'done', 'partial'];
/** Màu chữ của nhãn nhỏ trên thẻ (token sẵn có). */
const TAG_TEXT: Partial<Record<TripStatus, string>> = { draft: 'text-fg-muted', done: 'text-success-soft-fg', partial: 'text-warning-soft-fg' };

export interface WeekViewProps {
  trips: Trip[];
  days: string[];
  todayIso: string;
  canEdit: boolean;
  /** Ô vừa lưu ("khóa dòng:ngày"): thẻ tương ứng sáng nhẹ một lần (AC-DEL-03.22). */
  flashCells: ReadonlySet<string>;
  /** Đang lọc đúng một NCC → ẩn tiêu đề nhóm NCC (trùng bộ lọc). */
  hideSupplier: boolean;
  /** Dòng có cặp thiếu nguồn sau "Đề xuất" (AC-DEL-03.24): khóa dòng → nhãn chữ; thẻ chuyến của dòng đó có ⚠. */
  shortageByLine?: ReadonlyMap<string, string>;
  onOpen: (trip: Trip) => void;
  onMove: (lineKey: string, from: number, to: number) => void;
}

/** Nền và viền cột ngày theo thứ tự ưu tiên: đang thả > hôm nay > đã qua > Chủ nhật > thường. */
function columnTone(over: boolean, today: boolean, past: boolean, sunday: boolean): string {
  if (over) return 'border-primary bg-primary-tint';
  if (today) return 'border-primary bg-surface-raised ring-1 ring-primary';
  if (past) return 'border-danger/25 bg-danger-soft';
  if (sunday) return 'border-line bg-surface-muted';
  return 'border-line bg-surface-raised';
}

export function WeekView({ trips, days, todayIso, canEdit, flashCells, hideSupplier, shortageByLine, onOpen, onMove }: WeekViewProps) {
  const { t, fmt } = useI18n();
  const c = t.deliveryPlans.calendar;
  const weekdays = t.deliveryPlans.weekdaysLong;
  const help = useHelp('delivery.week');
  const drag = useRef<{ lineKey: string; day: number } | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const counts = dayCounts(trips);
  const anyPast = days.some((iso) => isPastDay(iso, todayIso));

  return (
    <div className="flex flex-col gap-3">
      <div className="@container">
        <div className="grid grid-cols-1 gap-2 @min-[520px]:grid-cols-2 @min-[760px]:grid-cols-4 @min-[1100px]:grid-cols-7">
          {days.map((iso, d) => {
            const isToday = iso === todayIso;
            const past = isPastDay(iso, todayIso);
            const groups = groupDay(trips, d);
            const sunday = d === 6;
            return (
              <section
                key={iso}
                aria-label={c.dayAria(weekdays[d], dm(iso), past)}
                data-day={d}
                data-past={past || undefined}
                className={`flex min-w-0 flex-col rounded border ${columnTone(over === d, isToday, past, sunday)}`}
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
                <header className={`border-b px-2 py-1.5 ${isToday ? 'border-primary' : past ? 'border-danger/25' : 'border-line'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className={`flex min-w-0 items-center gap-1 text-xs font-semibold uppercase tracking-wide ${past ? 'text-danger-soft-fg' : 'text-fg-muted'}`}>
                      <span className="truncate">{weekdays[d]}</span>
                      {isToday && <span className="shrink-0 rounded bg-primary px-1 py-0.5 text-[10px] font-semibold normal-case tracking-normal text-primary-fg">{c.today}</span>}
                    </span>
                    <span className={`shrink-0 text-base font-semibold tabular-nums ${isToday ? 'text-primary' : past ? 'text-danger-soft-fg' : ''}`}>{dm(iso)}</span>
                  </div>
                  {counts.count[d] > 0 && (
                    <p className="flex items-baseline justify-between gap-2 text-xs text-fg-muted">
                      <span>{c.trips(fmt.int(counts.count[d]))}</span>
                      <b className="font-semibold tabular-nums text-fg">
                        {fmt.dec(counts.tons[d], 3)} {c.tonUnit}
                      </b>
                    </p>
                  )}
                  {sunday && !past && counts.count[d] === 0 && <p className="text-xs text-fg-muted">{c.sunday}</p>}
                </header>
                <div className="flex min-h-10 flex-1 flex-col gap-1.5 p-1.5">
                  {groups.map((g) => (
                    <div key={g.supplierCode} className="flex min-w-0 flex-col">
                      {!hideSupplier && (
                        <div className="flex items-baseline justify-between gap-2 border-l-2 border-primary px-1.5 text-xs font-semibold text-primary">
                          <span className="min-w-0 truncate" title={`${g.supplierCode} · ${g.supplierName}`}>
                            <SupplierLabel name={g.supplierName || g.supplierCode} shortName={g.supplierShortName} />
                          </span>
                          <span className="shrink-0 tabular-nums">{fmt.dec(g.tons, 3)}</span>
                        </div>
                      )}
                      {/* Thẻ thụt 10px so với mép tiêu đề NCC (vạch 1px + đệm 9px, như bản FE), vạch dọc mảnh tới hết nhóm (AC-DEL-03.30); ẩn tiêu đề NCC thì không thụt. */}
                      <div data-supplier-cards className={`flex min-w-0 flex-col gap-1 ${hideSupplier ? '' : 'border-l border-primary/35 pl-[9px] pt-1'}`}>
                        {g.trips.map((trip) => (
                          <TripCard key={`${trip.lineKey}|${trip.day}`} trip={trip} warn={shortageByLine?.get(trip.lineKey)} saved={flashCells.has(`${trip.lineKey}:${trip.day}`)} canEdit={canEdit} onOpen={onOpen} onDragStart={() => (drag.current = { lineKey: trip.lineKey, day: trip.day })} onDragEnd={() => ((drag.current = null), setOver(null))} />
                        ))}
                      </div>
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
        {TAGGED.map((s) => (
          <StatusChip key={s} tone={STATUS_TONE[s]}>
            {c.status[s]}
          </StatusChip>
        ))}
        {anyPast && (
          <span className="inline-flex items-center gap-1">
            <span aria-hidden="true" className="inline-block size-3 rounded-sm border border-danger/25 bg-danger-soft" />
            {c.pastDay}
          </span>
        )}
        {canEdit && <HelpButton help={help} kind="usage" className="ml-auto" />}
      </div>
      {/* Chỉ xem là trạng thái quyền nên luôn hiện; cách kéo thả ẩn sau nút "Cách dùng" (AC-ALL-07.22). */}
      {canEdit ? <HelpPanel help={help} lines={[c.dragHint]} /> : <p className="text-xs text-fg-muted">{c.readOnlyHint}</p>}
    </div>
  );
}

function TripCard({ trip, warn, saved, canEdit, onOpen, onDragStart, onDragEnd }: { trip: Trip; warn?: string; saved: boolean; canEdit: boolean; onOpen: (t: Trip) => void; onDragStart: () => void; onDragEnd: () => void }) {
  const { t, fmt } = useI18n();
  const c = t.deliveryPlans.calendar;
  const tons = fmt.dec(trip.tons, 3);
  const status = c.status[trip.status];
  const po = poLabel(trip.poNumber, trip.factoryCode);
  const poText = po.kind === 'po' ? `PO ${po.full}` : c.poLater;
  // Nhãn ngắn (Nháp, Đủ, Một phần) dùng chung bộ chữ của Excel; nhãn đủ nằm ở aria-label và title.
  const tag = TAGGED.includes(trip.status) ? t.deliveryPlans.xlsx.status[trip.status] : null;
  return (
    <button
      type="button"
      draggable={canEdit}
      data-card={`${trip.lineKey}|${trip.day}`}
      aria-label={c.cardAria(`${trip.materialCode} ${trip.materialName}`, trip.factoryCode, poText, tons, status)}
      title={`${trip.materialCode} · ${trip.materialName}\n${trip.factoryCode} · ${poText}\n${status}${warn ? `\n${warn}` : ''}`}
      className={`block w-full min-w-0 rounded border bg-surface px-2 py-1 text-left text-fg hover:border-primary hover:bg-primary-tint max-md:min-h-10 ${
        trip.status === 'draft' ? 'border-dashed border-line-strong' : 'border-line'
      } ${canEdit ? 'cursor-grab active:cursor-grabbing' : ''} ${saved ? 'row-flash' : ''} ${FOCUS_RING}`}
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
      <span className="flex items-baseline justify-between gap-2">
        <b className="min-w-0 truncate text-xs font-semibold">
          {trip.materialCode}
          {warn && (
            <>
              <AlertTriangle aria-hidden="true" focusable="false" strokeWidth={2} className="ml-1 inline size-3.5 align-[-2px] text-warning" />
              <span className="sr-only"> ({warn})</span>
            </>
          )}
        </b>
        <span className="shrink-0 text-sm font-semibold tabular-nums">{tons}</span>
      </span>
      {/* Nhãn trạng thái nằm ở dòng tên NL (tên có title), để dòng PO luôn đủ chỗ. */}
      <span className="flex min-w-0 items-baseline gap-1 text-xs leading-tight">
        <span className="min-w-0 flex-1 truncate text-fg-muted">{trip.materialName}</span>
        {tag && <span className={`shrink-0 text-[11px] font-semibold ${TAG_TEXT[trip.status] ?? ''}`}>{tag}</span>}
      </span>
      <span className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] leading-tight">
        <span className="shrink-0 rounded-chip border border-line-strong px-1 text-fg-muted">{trip.factoryCode}</span>
        {po.kind === 'po' ? (
          <span className="min-w-0 truncate font-medium tabular-nums text-fg">{po.text}</span>
        ) : (
          <span className="min-w-0 truncate rounded-chip bg-warning-soft px-1 font-medium italic text-warning-soft-fg">{c.poLater}</span>
        )}
      </span>
    </button>
  );
}
