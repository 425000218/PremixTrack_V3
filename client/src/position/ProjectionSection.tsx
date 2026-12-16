// Dự phóng tồn 28 ngày của một cặp (F04c, BR-34, BR-34a; AC-POS-01.3, AC-LOC-01.1): hai tầng, "đã lên lịch" (kế hoạch giao + TO đi đường)
// và "theo đề xuất" (thêm các lần giao đề xuất BR-36). Mọi số do server tính ở domain (G3); đây chỉ hiển thị, không dùng xếp mức (BR-10).
import { lazy, Suspense, useId, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '../ui/Button';
import { Skeleton } from '../ui/Skeleton';
import { FOCUS_RING } from '../ui/styles';
import { projectionEventIndexes } from './detailLogic';
import { FoldBlock, type FoldBlockProps } from './FoldBlock';
import type { Projection, ProjectionCellState } from './positionApi';
import { useDisplay } from './positionUi';
import { PLAN_DAY_LIMIT, plannedDates, shortDate } from './projectionChartData';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

const STATE_CLASS: Record<ProjectionCellState, string> = {
  OK: '',
  BELOW_SAFETY: 'text-warning',
  NEGATIVE: 'font-semibold text-danger',
};

// Biểu đồ Recharts tải riêng (React.lazy) để Recharts không nằm trong gói của trang Vị thế (AC-POS-01.67).
const ProjectionChart = lazy(() => import('../reports/charts/ProjectionChart'));

/** Mốc: dưới 640 px một dòng "nhãn … giá trị" (AC-POS-01.33), từ 640 px nhãn trên giá trị dưới như cũ. */
function Milestone({ label, value, hint }: { label: string; value: string; hint?: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 sm:block">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="text-right font-medium sm:text-left">{value}</dd>
      {hint && <dd className="basis-full text-right text-xs text-fg-muted sm:text-left">{hint}</dd>}
    </div>
  );
}

export function ProjectionSection({ projection, compact = false, open, onToggle, shortageAction = null, planHref }: Pick<FoldBlockProps, 'open' | 'onToggle' | 'compact'> & { projection: Projection | null; /** Nút đặt cạnh mốc "Thiếu nguồn" (AC-POS-01.92: "Tạo đề nghị mua"); null = không có. */ shortageAction?: ReactNode; /** Đích Kế hoạch giao của một ngày có lịch giao (AC-POS-01.107, .108); không truyền khi thiếu `delivery-plan.view`. */ planHref?: (date: string) => string }) {
  const navigate = useNavigate();
  const { t, fmt, kg, date } = useDisplay();
  const help = useHelp('position.projection');
  const tableId = useId();
  // Mặc định chỉ ngày có sự kiện (AC-POS-01.25); đổi cặp thì PositionDetailBody gắn key mới nên trở về mặc định.
  const [showAll, setShowAll] = useState(false);
  // Bảng đóng hẳn mặc định, mở bằng nút "Xem bảng dự phóng" (AC-POS-01.25); biểu đồ và các mốc vẫn hiện.
  const [tableOpen, setTableOpen] = useState(false);
  const sectionId = useId();
  const pj = t.position.projection;
  const title = pj.title;
  if (projection === null) {
    return (
      <FoldBlock title={title} compact={compact} open={open} onToggle={onToggle}>
        <p className="text-sm text-fg-muted">{pj.noDemand}</p>
      </FoldBlock>
    );
  }
  const { tier1, tier2 } = projection;
  const eventIdx = projectionEventIndexes(projection.days);
  const planDays = planHref ? plannedDates(projection.days) : [];
  const morePlanDays = planDays.length - PLAN_DAY_LIMIT;
  const dayTap = `inline-flex min-h-8 items-center justify-center rounded px-1 text-primary hover:underline max-md:min-h-10 max-md:min-w-10 ${FOCUS_RING}`;
  const rows = showAll ? projection.days : eventIdx.map((i) => projection.days[i]);
  const hidden = projection.days.length - eventIdx.length;
  const mile = (iso: string | null) => (iso === null ? pj.neverWithin : date(iso));
  return (
    <FoldBlock title={title} compact={compact} open={open} onToggle={onToggle}>
      {projection.belowSafetyAtC && (
        <p className="rounded bg-warning-soft px-3 py-2 text-sm text-warning-soft-fg">{pj.belowSafety}</p>
      )}
      <dl className="grid grid-cols-1 gap-1 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        <Milestone label={pj.stockout1} value={mile(tier1.stockoutDate)} />
        <Milestone label={pj.needBy1} value={mile(tier1.needByDate)} />
        <Milestone label={pj.needBy2} value={mile(tier2.needByDate)} />
        <Milestone label={pj.orderBy} value={tier2.orderByDate ? date(tier2.orderByDate) : t.position.dash} hint={tier2.orderByMissing ? pj.missing[tier2.orderByMissing] : null} />
        <Milestone label={pj.shortage} value={tier2.sourceShortage ? pj.shortageValue(date(tier2.sourceShortage.fromDate), kg(tier2.sourceShortage.kg)) : pj.shortageNone} />
      </dl>
      {tier2.sourceShortage && shortageAction && <div className="flex justify-end">{shortageAction}</div>}
      {/* AC-POS-01.67, .68: biểu đồ đường 28 ngày phía trên bảng; cao 240 px ở trang, 160 px ở ngăn kéo; chú giải nằm trong biểu đồ. */}
      <Suspense
        fallback={
          <div aria-busy="true" style={{ height: compact ? 160 : 240 }}>
            <span className="sr-only">{pj.chart.loading}</span>
            <Skeleton className="h-full" />
          </div>
        }
      >
        <ProjectionChart projection={projection} compact={compact} onDayClick={planHref && ((day) => navigate(planHref(day)))} />
      </Suspense>
      {projection.deliveries.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-medium">{pj.deliveries(projection.deliveries.length)}</h3>
          <ul className="list-disc pl-5 text-sm">
            {projection.deliveries.map((d) => (
              <li key={d.date}>
                {pj.delivery({
                  date: date(d.date),
                  kg: kg(d.kg),
                  trips: d.k,
                  unitKg: kg(d.unitKg),
                  capped: d.kg < d.k * d.unitKg,
                  from: d.lines.map((l) => `${l.poNumber} ${kg(l.kg)}`).join(', '),
                  lateMilestone: d.late ? date(d.milestoneDate) : null,
                  doiAfter: fmt.dec(d.doiAfter, 3),
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* AC-POS-01.34: số kg trong bảng làm tròn số nguyên (fmt.kg), giá trị và màu theo trạng thái server trả giữ nguyên. AC-POS-01.24, .25: bảng đóng mặc định; mở ra là 3 cột, mỗi ô hai dòng, không cuộn ngang, mặc định chỉ ngày có sự kiện (chọn ở detailLogic, không tính lại số). */}
      {/* UI-10 (AC-ALL-07.22, sửa AC-POS-01.33): ghi chú dự phóng ẩn sau nút "Cách tính" cùng hàng nút bảng, ở mọi bề rộng, không thêm hàng. */}
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <Button aria-expanded={tableOpen} aria-controls={sectionId} onClick={() => setTableOpen((v) => !v)}>
            {tableOpen ? pj.closeTable : pj.openTable}
          </Button>
          <HelpButton help={help} kind="calc" />
          {/* AC-POS-01.118, .119: ngày có lịch giao bấm được ngay (điện thoại, bàn phím), cùng hàng nút; chỉ xuống hàng khi không đủ chỗ. */}
          {planHref && planDays.length > 0 && (
            <div role="group" aria-label={pj.planLink} className="flex flex-wrap items-center text-sm">
              <span className="mr-1 text-fg-muted">{pj.planDays}:</span>
              {planDays.slice(0, PLAN_DAY_LIMIT).map((day, i) => (
                <span key={day} className="inline-flex items-center">
                  {i > 0 && <span aria-hidden="true" className="text-fg-muted">·</span>}
                  <Link className={dayTap} to={planHref(day)} aria-label={pj.planLinkAria(date(day))}>
                    {shortDate(day)}
                  </Link>
                </span>
              ))}
              {morePlanDays > 0 && (
                <Button variant="ghost" size="sm" className="max-md:min-w-10" aria-controls={sectionId} aria-expanded={tableOpen} aria-label={pj.planMoreAria(morePlanDays)} onClick={() => setTableOpen(true)}>
                  +{morePlanDays}
                </Button>
              )}
            </div>
          )}
        </div>
        <HelpPanel help={help} lines={[pj.note(kg(projection.safetyKg))]} className="mt-1" />
      </div>
      {tableOpen && (
      <div id={sectionId} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fg-muted">{showAll ? '' : pj.eventsOnly(rows.length, projection.days.length)}</p>
        {hidden > 0 && (
          <Button aria-expanded={showAll} aria-controls={tableId} onClick={() => setShowAll((v) => !v)}>
            {showAll ? pj.collapse(hidden) : pj.showAll(projection.days.length, hidden)}
          </Button>
        )}
      </div>
      <div id={tableId} className={showAll ? 'relative max-h-96 overflow-y-auto' : undefined}>
        <table className="w-full text-right text-sm">
          <thead className={`bg-surface-muted text-fg-muted ${showAll ? "sticky top-0" : ""}`}>
            <tr>
              <th className="px-2 py-1.5 text-left font-medium">{pj.col.date}</th>
              <th className="px-2 py-1.5 font-medium">
                {pj.col.arrive}
                <span className="block text-xs font-normal">{pj.col.arriveHint}</span>
              </th>
              <th className="px-2 py-1.5 font-medium">
                {pj.col.stock}
                <span className="block text-xs font-normal">{pj.col.stockHint}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.date} className="border-t border-line align-top even:bg-primary-soft">
                <td className="px-2 py-1 text-left">
                  {date(d.date)}
                  {/* AC-POS-01.108: dòng thứ hai của ô ngày (ô "Hàng về" đã cao hai dòng); vùng chạm mở bằng lớp phủ, nên dòng không cao thêm. */}
                  {planHref && d.plannedKg !== 0 && (
                    <div className="h-5">
                      <Link className={`relative inline-block whitespace-nowrap rounded text-primary hover:underline max-md:after:absolute max-md:after:-inset-x-1 max-md:after:-inset-y-2.5 ${FOCUS_RING}`} to={planHref(d.date)} aria-label={pj.planLinkAria(date(d.date))}>
                        {pj.planLink}
                      </Link>
                    </div>
                  )}
                </td>
                <td className="px-2 py-1">
                  {(d.plannedKg !== 0 || d.plannedOutKg !== 0 || d.plannedInKg !== 0 || d.inTransitKg !== 0 || d.suggestedKg !== 0) && (
                    <>
                      <div className="min-h-5">
                        {d.plannedKg !== 0 && (
                          <>
                            <span className="sr-only">{pj.col.planned}: </span>
                            {fmt.kg(d.plannedKg)}
                          </>
                        )}
                        {/* AC-POS-01.106: TO chờ xuất, chờ về ghi rõ, tách hai chiều (BR-81), số do server trả. */}
                        {d.plannedOutKg !== 0 && (
                          <span className="whitespace-nowrap">
                            {d.plannedKg !== 0 && ' · '}
                            {pj.pendingOut} <strong className="font-semibold">−{fmt.kg(d.plannedOutKg)}</strong>
                          </span>
                        )}
                        {d.plannedInKg !== 0 && (
                          <span className="whitespace-nowrap">
                            {(d.plannedKg !== 0 || d.plannedOutKg !== 0) && ' · '}
                            {pj.pendingIn} <strong className="font-semibold text-primary">+{fmt.kg(d.plannedInKg)}</strong>
                          </span>
                        )}
                      </div>
                      <div className="min-h-5">
                        {d.inTransitKg !== 0 && (
                          <>
                            <span className="sr-only">{pj.col.inTransit}: </span>
                            {fmt.kg(d.inTransitKg)}
                          </>
                        )}
                        {d.inTransitKg !== 0 && d.suggestedKg !== 0 && ' · '}
                        {d.suggestedKg !== 0 && (
                          <span className="text-success">
                            <span className="sr-only">{pj.col.suggested}: </span>
                            {fmt.kg(d.suggestedKg)}
                          </span>
                        )}
                      </div>
                    </>
                  )}
                </td>
                <td className="px-2 py-1">
                  <div className={STATE_CLASS[d.state1]}>
                    <span className="sr-only">{pj.col.stock1}: </span>
                    {fmt.kg(d.stock1Kg)}
                  </div>
                  <div className={STATE_CLASS[d.state2]}>
                    <span className="sr-only">{pj.col.stock2}: </span>
                    {fmt.kg(d.stock2Kg)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </div>
      )}
    </FoldBlock>
  );
}
