// Dự phóng tồn 28 ngày của một cặp (F04c, BR-34, BR-34a; AC-POS-01.3, AC-LOC-01.1): hai tầng, "đã lên lịch" (kế hoạch giao + TO đi đường)
// và "theo đề xuất" (thêm các lần giao đề xuất BR-36). Mọi số do server tính ở domain (G3); đây chỉ hiển thị, không dùng xếp mức (BR-10).
import { Card } from '../ui/Card';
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
function Chart({ projection, label }: { projection: Projection; label: string }) {
  const { days, safetyKg } = projection;
  const all = [...days.flatMap((d) => [d.stock1Kg, d.stock2Kg]), safetyKg, 0];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (days.length - 1);
  const y = (v: number) => H - PAD - ((v - min) * (H - 2 * PAD)) / span;
  const line = (pick: (d: (typeof days)[number]) => number) => days.map((d, i) => `${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" role="img" aria-label={label}>
      <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} className="stroke-line-strong" />
      <line x1={PAD} x2={W - PAD} y1={y(safetyKg)} y2={y(safetyKg)} strokeDasharray="4 3" className="stroke-warning" />
      <polyline points={line((d) => d.stock1Kg)} fill="none" strokeWidth="2" className="stroke-primary" />
      <polyline points={line((d) => d.stock2Kg)} fill="none" strokeWidth="2" strokeDasharray="6 3" className="stroke-success" />
    </svg>
  );
}

function Milestone({ label, value, hint }: { label: string; value: string; hint?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
      {hint && <dd className="text-xs text-fg-muted">{hint}</dd>}
    </div>
  );
}

export function ProjectionSection({ projection }: { projection: Projection | null }) {
  const { t, fmt, kg, date } = useDisplay();
  const pj = t.position.projection;
  const title = pj.title;
  if (projection === null) {
    return (
      <Card title={title} band bodyClassName="p-4">
        <p className="text-sm text-fg-muted">{pj.noDemand}</p>
      </Card>
    );
  }
  const { tier1, tier2 } = projection;
  const mile = (iso: string | null) => (iso === null ? pj.neverWithin : date(iso));
  return (
    <Card title={title} band bodyClassName="flex flex-col gap-3 p-4">
      <p className="text-xs text-fg-muted">{pj.note(kg(projection.safetyKg))}</p>
      {projection.belowSafetyAtC && (
        <p className="rounded bg-warning-soft px-3 py-2 text-sm text-warning-soft-fg">{pj.belowSafety}</p>
      )}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Milestone label={pj.stockout1} value={mile(tier1.stockoutDate)} />
        <Milestone label={pj.needBy1} value={mile(tier1.needByDate)} />
        <Milestone label={pj.needBy2} value={mile(tier2.needByDate)} />
        <Milestone label={pj.orderBy} value={tier2.orderByDate ? date(tier2.orderByDate) : t.position.dash} hint={tier2.orderByMissing ? pj.missing[tier2.orderByMissing] : null} />
        <Milestone label={pj.shortage} value={tier2.sourceShortage ? pj.shortageValue(date(tier2.sourceShortage.fromDate), kg(tier2.sourceShortage.kg)) : pj.shortageNone} />
      </dl>
      <Chart projection={projection} label={pj.chartLabel} />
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
      <div className="max-h-96 overflow-auto">
        <table className="w-full min-w-max text-right text-sm">
          <thead className="sticky top-0 bg-primary-tint text-primary">
            <tr>
              <th className="px-3 py-2 text-left font-semibold">{pj.col.date}</th>
              <th className="px-3 py-2 font-semibold">{pj.col.planned}</th>
              <th className="px-3 py-2 font-semibold">{pj.col.inTransit}</th>
              <th className="px-3 py-2 font-semibold">{pj.col.suggested}</th>
              <th className="px-3 py-2 font-semibold">{pj.col.stock1}</th>
              <th className="px-3 py-2 font-semibold">{pj.col.stock2}</th>
            </tr>
          </thead>
          <tbody>
            {projection.days.map((d) => (
              <tr key={d.date} className="border-t border-line even:bg-primary-soft">
                <td className="px-3 py-1 text-left">{date(d.date)}</td>
                <td className="px-3 py-1">{d.plannedKg ? kg(d.plannedKg) : ''}</td>
                <td className="px-3 py-1">{d.inTransitKg ? kg(d.inTransitKg) : ''}</td>
                <td className="px-3 py-1 text-success">{d.suggestedKg ? kg(d.suggestedKg) : ''}</td>
                <td className={`px-3 py-1 ${STATE_CLASS[d.state1]}`}>{kg(d.stock1Kg)}</td>
                <td className={`px-3 py-1 ${STATE_CLASS[d.state2]}`}>{kg(d.stock2Kg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
