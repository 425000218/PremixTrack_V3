// Thẻ "Lịch NCC giao" của Bảng điều khiển (AC-VIE-01.7 → .9): chuyến giao của một ngày, gom theo nhà cung cấp, đổi ngày bằng nút trước / sau / Hôm nay.
// Dữ liệu là `GET /delivery-plans` (tuần chứa ngày đang xem; đổi sang tuần khác thì tải tuần đó); quyền `delivery-plan.view` và phạm vi nhà máy do server kiểm.
// Chỉ gắn thẻ này khi người dùng có quyền xem (DashboardPage), nên thiếu quyền thì không có lời gọi nào. Chỉ xem; bấm chuyến → Kế hoạch giao.
// Trạng thái chuyến lấy từ `tripStatus` (cùng nguồn với ảnh chụp lịch); giao diện không tính số mới (G3).
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck } from 'lucide-react';
import { ApiError, localizeApiMessage } from '../api/client';
import { getWeek, type PlanWeek } from '../delivery-plans/deliveryPlanApi';
import type { TripStatus } from '../delivery-plans/planTrips';
import { addDays, mondayOf, weekdayIndex, weekLinkPath } from '../delivery-plans/weekLink';
import { useDisplay } from '../position/positionUi';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { StatusChip, type ChipTone } from '../ui/StatusChip';
import { SupplierLabel } from '../ui/SupplierLabel';
import { ALERT_ERROR, FOCUS_RING } from '../ui/styles';
import { nearestTripDay, scheduleOfDay, type ScheduleTrip } from './deliverySchedule';

const STATUS_TONE: Record<TripStatus, ChipTone> = { draft: 'neutral', done: 'success', partial: 'warning', late: 'danger', planned: 'info' };

/** Nút của hàng đổi ngày: nhìn 28px (AC-VIE-01.19); dưới 768px vùng chạm vẫn 40px nhờ `::after` nới 6px mỗi phía (AC-ALL-07.6). */
const NAV_BUTTON = 'relative h-7 shrink-0 py-0! max-md:min-h-0! max-md:min-w-0! max-md:after:absolute max-md:after:-inset-1.5';
const NAV_ARROW = `${NAV_BUTTON} w-7 px-0!`;
const NAV_TODAY = `${NAV_BUTTON} w-7 px-0! text-xs! @[20rem]:w-auto @[20rem]:px-2!`;

export function DeliveryScheduleCard({ factoryId, todayIso }: { factoryId: string; todayIso: string }) {
  const { t, fmt, date } = useDisplay();
  const s = t.dashboard.schedule;
  const [day, setDay] = useState(todayIso);
  const [week, setWeek] = useState<PlanWeek | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const weekStart = mondayOf(day);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getWeek({ weekStart, factoryId: factoryId || undefined }, controller.signal)
      .then(setWeek)
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setWeek(null);
        setError(err instanceof ApiError ? localizeApiMessage(err.message) : '');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [weekStart, factoryId, reloadKey]);

  // Tuần đang giữ phải đúng tuần của ngày đang xem: đổi tuần thì chưa vẽ gì cho tới khi tuần mới về (tránh nháy "không có chuyến").
  const ready = week !== null && week.weekStart === weekStart && !error;
  const schedule = ready ? scheduleOfDay(week, day, todayIso) : null;
  const nearest = ready && schedule?.groups.length === 0 ? nearestTripDay(week, day, todayIso) : null;
  const tons = (v: number) => fmt.dec(v, 3);

  const statusLabel = (trip: ScheduleTrip) => (trip.status === 'partial' ? s.status.partial(tons(trip.received), tons(trip.tons)) : s.status[trip.status]);

  return (
    <div data-testid="dashboard-schedule" className="h-full">
      <Card
        title={s.title}
        busy={loading}
        className="flex h-full flex-col"
        // Từ lg: thẻ cao bằng hàng ba cột của Bảng điều khiển và cuộn trong thẻ; màn hẹp xếp chồng, giới hạn chiều cao để không kéo dài trang.
        bodyClassName="relative min-h-0 flex-1 overflow-y-auto p-4 max-lg:max-h-[26rem]"
        actions={
          // Hàng đổi ngày KHÔNG BAO GIỜ xuống dòng (AC-VIE-01.19): co theo bề rộng chỗ nó được nhận (container query), không theo bề rộng màn hình.
          // Hết chỗ cạnh tiêu đề thì cả hàng xuống dưới tiêu đề. Hẹp dần: "Hôm nay" còn biểu tượng, rồi nhãn bỏ thứ (trình đọc màn hình vẫn đọc).
          <div className="@container min-w-[min(100%,15.75rem)] flex-1">
            <div data-testid="schedule-nav" className="flex flex-nowrap items-center justify-end gap-1 max-md:px-1.5">
              <Button className={NAV_ARROW} aria-label={s.prevDay} title={s.prevDay} onClick={() => setDay(addDays(day, -1))}>
                ‹
              </Button>
              {/* Độ rộng cố định theo từng nấc: nhãn đổi ngày không làm các nút nhảy (AC-VIE-01.7). */}
              <span
                className="w-20 shrink-0 whitespace-nowrap text-center text-xs font-medium tabular-nums @[15.75rem]:w-36 @[20rem]:w-[10.5rem] @[20rem]:text-sm"
                data-testid="schedule-day"
                aria-live="polite"
              >
                <span className="sr-only @[15.75rem]:not-sr-only">{t.deliveryPlans.weekdaysLong[weekdayIndex(day)]} · </span>
                {date(day)}
              </span>
              <Button className={NAV_ARROW} aria-label={s.nextDay} title={s.nextDay} onClick={() => setDay(addDays(day, 1))}>
                ›
              </Button>
              <Button className={NAV_TODAY} aria-label={s.today} title={s.today} disabled={day === todayIso} onClick={() => setDay(todayIso)}>
                <CalendarCheck aria-hidden="true" focusable="false" className="size-4 shrink-0 @[20rem]:hidden" />
                <span className="hidden whitespace-nowrap @[20rem]:inline">{s.today}</span>
              </Button>
            </div>
          </div>
        }
      >
        {error !== null && (
          <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
            <span>{error || s.loadError}</span>
            <Button onClick={() => setReloadKey((k) => k + 1)}>{t.dashboard.retry}</Button>
          </div>
        )}
        {error === null && !schedule && <p className="text-sm text-fg-muted">{s.loading}</p>}
        {schedule && schedule.groups.length === 0 && (
          // Ngày trống (UI-2, AC-VIE-01.14): nói chuyến gần nhất trong tuần đã tải và cho nhảy tới ngày đó, thay cho một câu chung chung.
          <div data-testid="schedule-empty" className="flex flex-col items-start gap-2 text-sm">
            <p className="text-fg-muted">{s.empty}</p>
            {nearest ? (
              <p>
                {s.nearest(t.deliveryPlans.weekdaysLong[weekdayIndex(nearest.day)], date(nearest.day), nearest.trips)}{' '}
                <button type="button" onClick={() => setDay(nearest.day)} className={`rounded-control font-medium text-primary hover:underline max-md:min-h-10 ${FOCUS_RING}`}>
                  {s.goToDay}
                </button>
              </p>
            ) : (
              <p className="text-fg-muted">{s.weekEmpty}</p>
            )}
          </div>
        )}
        {schedule && schedule.groups.length > 0 && (
          <div className="flex flex-col gap-3">
            <p className="px-2 text-xs text-fg-muted">{s.summary(schedule.trips, tons(schedule.tons))}</p>
            {schedule.groups.map((g) => (
              <section key={g.supplierCode} aria-label={`${g.supplierCode} ${g.supplierName}`}>
                <div className="flex items-baseline justify-between gap-3 border-b border-line px-2 pb-1 text-sm font-semibold">
                  <span className="min-w-0 truncate">
                    {g.supplierCode} · <SupplierLabel name={g.supplierName} shortName={g.supplierShortName} />
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-right tabular-nums">
                    {tons(g.tons)} {s.tons}
                  </span>
                </div>
                <ul className="mt-1 flex flex-col gap-1">
                  {g.trips.map((trip) => (
                    <li key={trip.lineKey}>
                      <Link
                        to={weekLinkPath(trip.factoryId, day)}
                        aria-label={s.openAria(trip.materialCode, trip.factoryCode, trip.supplierName)}
                        className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 rounded-control px-2 py-1.5 text-sm hover:bg-primary-tint max-md:min-h-10 ${FOCUS_RING}`}
                      >
                        <span className="min-w-0">
                          <span className="font-medium">{trip.materialCode}</span>
                          <span className="block truncate text-xs text-fg-muted" title={trip.materialName}>
                            {trip.materialName}
                          </span>
                        </span>
                        <span className="whitespace-nowrap text-right font-semibold tabular-nums">
                          {tons(trip.tons)} {s.tons}
                        </span>
                        <span className="col-span-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="rounded-chip border border-line bg-surface-muted px-1.5 py-0.5 text-xs">{trip.factoryCode}</span>
                          <span className="text-xs text-fg-muted">{trip.poNumber ?? s.noPo}</span>
                          <StatusChip tone={STATUS_TONE[trip.status]}>{statusLabel(trip)}</StatusChip>
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
