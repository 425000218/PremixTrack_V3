// Dự phóng tồn 28 ngày của một cặp (F04c, BR-34, BR-34a; AC-POS-01.3, AC-LOC-01.1): hai tầng, "đã lên lịch" (kế hoạch giao + TO đi đường)
// và "theo đề xuất" (thêm các lần giao đề xuất BR-36). Mọi số do server tính ở domain (G3); đây chỉ hiển thị, không dùng xếp mức (BR-10).
import { useId, useState } from 'react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { projectionEventIndexes } from './detailLogic';
import type { Projection, ProjectionCellState } from './positionApi';
import { useDisplay } from './positionUi';

const STATE_CLASS: Record<ProjectionCellState, string> = {
  OK: '',
  BELOW_SAFETY: 'text-warning',
  NEGATIVE: 'font-semibold text-danger',
};

const W = 640;
const H = 140;
const PAD = 8;

/** Đường tồn hai tầng + đường mức an toàn; trục dọc tự co theo số lớn nhất / nhỏ nhất. */
function Chart({ projection, label, compact }: { projection: Projection; label: string; compact: boolean }) {
  const { days, safetyKg } = projection;
  const all = [...days.flatMap((d) => [d.stock1Kg, d.stock2Kg]), safetyKg, 0];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (days.length - 1);
  const y = (v: number) => H - PAD - ((v - min) * (H - 2 * PAD)) / span;
  const line = (pick: (d: (typeof days)[number]) => number) => days.map((d, i) => `${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={compact ? 'h-24 w-full sm:h-28' : 'h-36 w-full'} role="img" aria-label={label}>
      <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} className="stroke-line-strong" />
      <line x1={PAD} x2={W - PAD} y1={y(safetyKg)} y2={y(safetyKg)} strokeDasharray="4 3" className="stroke-warning" />
      <polyline points={line((d) => d.stock1Kg)} fill="none" strokeWidth="2" className="stroke-primary" />
      <polyline points={line((d) => d.stock2Kg)} fill="none" strokeWidth="2" strokeDasharray="6 3" className="stroke-success" />
    </svg>
  );
}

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

export function ProjectionSection({ projection, compact = false }: { projection: Projection | null; compact?: boolean }) {
  const { t, fmt, kg, date } = useDisplay();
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
      <Card title={title} band compact={compact} bodyClassName={compact ? "p-3" : "p-4"}>
        <p className="text-sm text-fg-muted">{pj.noDemand}</p>
      </Card>
    );
  }
  const { tier1, tier2 } = projection;
  const eventIdx = projectionEventIndexes(projection.days);
  const rows = showAll ? projection.days : eventIdx.map((i) => projection.days[i]);
  const hidden = projection.days.length - eventIdx.length;
  const mile = (iso: string | null) => (iso === null ? pj.neverWithin : date(iso));
  return (
    <Card title={title} band compact={compact} bodyClassName={`flex flex-col ${compact ? "gap-2 p-3" : "gap-3 p-4"}`}>
      {/* AC-POS-01.33: dưới 640 px ghi chú dài nằm sau nút "Xem bảng dự phóng" (còn mở ra được), từ 640 px hiện như cũ. */}
      <p className="text-xs text-fg-muted max-sm:hidden">{pj.note(kg(projection.safetyKg))}</p>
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
      <Chart projection={projection} label={pj.chartLabel} compact={compact} />
      <p className="flex flex-wrap gap-x-4 text-xs text-fg-muted">
        <span>
          <span className="text-primary">━</span> {pj.legendScheduled}
        </span>
        <span>
          <span className="text-success">┅</span> {pj.legendSuggested}
        </span>
        <span>
          <span className="text-warning">┅</span> {pj.legendSafety}
        </span>
      </p>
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
      <div>
        <Button aria-expanded={tableOpen} aria-controls={sectionId} onClick={() => setTableOpen((v) => !v)}>
          {tableOpen ? pj.closeTable : pj.openTable}
        </Button>
      </div>
      {tableOpen && (
      <div id={sectionId} className="flex flex-col gap-2">
      <p className="text-xs text-fg-muted sm:hidden">{pj.note(kg(projection.safetyKg))}</p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-fg-muted">{showAll ? '' : pj.eventsOnly(rows.length, projection.days.length)}</p>
        {hidden > 0 && (
          <Button aria-expanded={showAll} aria-controls={tableId} onClick={() => setShowAll((v) => !v)}>
            {showAll ? pj.collapse(hidden) : pj.showAll(projection.days.length, hidden)}
          </Button>
        )}
      </div>
      <div id={tableId} className={showAll ? 'max-h-96 overflow-y-auto' : undefined}>
        <table className="w-full text-right text-sm">
          <thead className={`bg-primary-tint text-primary ${showAll ? "sticky top-0" : ""}`}>
            <tr>
              <th className="px-2 py-1.5 text-left font-semibold">{pj.col.date}</th>
              <th className="px-2 py-1.5 font-semibold">
                {pj.col.arrive}
                <span className="block text-xs font-normal">{pj.col.arriveHint}</span>
              </th>
              <th className="px-2 py-1.5 font-semibold">
                {pj.col.stock}
                <span className="block text-xs font-normal">{pj.col.stockHint}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.date} className="border-t border-line align-top even:bg-primary-soft">
                <td className="px-2 py-1 text-left">{date(d.date)}</td>
                <td className="px-2 py-1">
                  {(d.plannedKg !== 0 || d.inTransitKg !== 0 || d.suggestedKg !== 0) && (
                    <>
                      <div className="min-h-5">
                        {d.plannedKg !== 0 && (
                          <>
                            <span className="sr-only">{pj.col.planned}: </span>
                            {fmt.kg(d.plannedKg)}
                          </>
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
    </Card>
  );
}
