// Dự phóng tồn 28 ngày của một cặp (F04c, BR-34, BR-34a; AC-POS-01.3, AC-LOC-01.1): hai tầng, "đã lên lịch" (kế hoạch giao + TO đi đường)
// và "theo đề xuất" (thêm các lần giao đề xuất BR-36). Mọi số do server tính ở domain (G3); đây chỉ hiển thị, không dùng xếp mức (BR-10).
import { CARD } from '../ui/styles';
import type { Projection, ProjectionCellState } from './positionApi';
import { formatDate, formatKg } from './positionUi';

const STATE_CLASS: Record<ProjectionCellState, string> = {
  OK: '',
  BELOW_SAFETY: 'text-amber-700 dark:text-amber-300',
  NEGATIVE: 'font-semibold text-red-700 dark:text-red-400',
};
const MISSING_LABEL = {
  NO_SUPPLIER: 'Chưa có nhà cung cấp để lấy lead time',
  NO_LEAD_TIME: 'Nhà cung cấp chưa nhập lead time',
  BEYOND_HORIZON: 'Không chạm mức an toàn trong 28 ngày',
} as const;

const W = 640;
const H = 140;
const PAD = 8;

/** Đường tồn hai tầng + đường mức an toàn; trục dọc tự co theo số lớn nhất / nhỏ nhất. */
function Chart({ projection }: { projection: Projection }) {
  const { days, safetyKg } = projection;
  const all = [...days.flatMap((d) => [d.stock1Kg, d.stock2Kg]), safetyKg, 0];
  const max = Math.max(...all);
  const min = Math.min(...all);
  const span = max - min || 1;
  const x = (i: number) => PAD + (i * (W - 2 * PAD)) / (days.length - 1);
  const y = (v: number) => H - PAD - ((v - min) * (H - 2 * PAD)) / span;
  const line = (pick: (d: (typeof days)[number]) => number) => days.map((d, i) => `${x(i).toFixed(1)},${y(pick(d)).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-36 w-full" role="img" aria-label="Đường tồn dự phóng 28 ngày: đã lên lịch, theo đề xuất, mức an toàn">
      <line x1={PAD} x2={W - PAD} y1={y(0)} y2={y(0)} className="stroke-slate-300 dark:stroke-slate-700" />
      <line x1={PAD} x2={W - PAD} y1={y(safetyKg)} y2={y(safetyKg)} strokeDasharray="4 3" className="stroke-amber-500" />
      <polyline points={line((d) => d.stock1Kg)} fill="none" strokeWidth="2" className="stroke-sky-600 dark:stroke-sky-400" />
      <polyline points={line((d) => d.stock2Kg)} fill="none" strokeWidth="2" strokeDasharray="6 3" className="stroke-violet-600 dark:stroke-violet-400" />
    </svg>
  );
}

function Milestone({ label, value, hint }: { label: string; value: string; hint?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
      {hint && <dd className="text-xs text-slate-500 dark:text-slate-400">{hint}</dd>}
    </div>
  );
}

export function ProjectionSection({ projection }: { projection: Projection | null }) {
  const title = 'Dự phóng tồn 28 ngày';
  if (projection === null) {
    return (
      <section className={`${CARD} flex flex-col gap-2 p-4`}>
        <h2 className="font-semibold">{title}</h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">Không có nhu cầu (tiêu hao/ngày bằng 0) nên không dự phóng.</p>
      </section>
    );
  }
  const { tier1, tier2 } = projection;
  const mile = (iso: string | null) => (iso === null ? 'Không chạm trong 28 ngày' : formatDate(iso));
  return (
    <section className={`${CARD} flex flex-col gap-3 p-4`} aria-label={title}>
      <h2 className="font-semibold">{title}</h2>
      <p className="text-xs text-slate-500 dark:text-slate-400">
        Chỉ để xem, không dùng xếp mức. Tầng 1 &quot;đã lên lịch&quot;: kế hoạch giao + TO đi đường. Tầng 2 &quot;theo đề xuất&quot;: thêm các lần giao đề xuất từ PO còn lại. Mức an toàn {formatKg(projection.safetyKg)} kg.
      </p>
      {projection.belowSafetyAtC && (
        <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
          Tồn khả dụng đã dưới mức an toàn tại ngày chốt: mốc cần hàng về trước là ngày chốt.
        </p>
      )}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Milestone label="Hết hàng (đã lên lịch)" value={mile(tier1.stockoutDate)} />
        <Milestone label="Cần hàng về trước (đã lên lịch)" value={mile(tier1.needByDate)} />
        <Milestone label="Cần hàng về trước (theo đề xuất)" value={mile(tier2.needByDate)} />
        <Milestone label="Đặt muộn nhất" value={tier2.orderByDate ? formatDate(tier2.orderByDate) : '—'} hint={tier2.orderByMissing ? MISSING_LABEL[tier2.orderByMissing] : null} />
        <Milestone label="Thiếu nguồn" value={tier2.sourceShortage ? `từ ${formatDate(tier2.sourceShortage.fromDate)}, ${formatKg(tier2.sourceShortage.kg)} kg` : 'Không'} />
      </dl>
      <Chart projection={projection} />
      <p className="flex flex-wrap gap-x-4 text-xs text-slate-500 dark:text-slate-400">
        <span>
          <span className="text-sky-600 dark:text-sky-400">━</span> Đã lên lịch
        </span>
        <span>
          <span className="text-violet-600 dark:text-violet-400">┅</span> Theo đề xuất
        </span>
        <span>
          <span className="text-amber-500">┅</span> Mức an toàn
        </span>
      </p>
      {projection.deliveries.length > 0 && (
        <div>
          <h3 className="mb-1 text-sm font-medium">Lần giao đề xuất ({projection.deliveries.length})</h3>
          <ul className="list-disc pl-5 text-sm">
            {projection.deliveries.map((d) => (
              <li key={d.date}>
                {formatDate(d.date)}: {formatKg(d.kg)} kg ({d.k} chuyến × {formatKg(d.unitKg)} kg{d.kg < d.k * d.unitKg ? `, giao tối đa PO còn lại` : ""}) từ {d.lines.map((l) => `${l.poNumber} ${formatKg(l.kg)}`).join(', ')}
                {d.late ? `, trễ so với mốc ${formatDate(d.milestoneDate)}` : ''}; DOI sau giao {d.doiAfter}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="max-h-96 overflow-auto">
        <table className="w-full min-w-max text-right text-sm">
          <thead className="sticky top-0 bg-slate-50 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <tr>
              <th className="px-3 py-2 text-left font-medium">Ngày</th>
              <th className="px-3 py-2 font-medium">Kế hoạch giao (kg)</th>
              <th className="px-3 py-2 font-medium">TO đi đường (kg)</th>
              <th className="px-3 py-2 font-medium">Đề xuất (kg)</th>
              <th className="px-3 py-2 font-medium">Tồn đã lên lịch (kg)</th>
              <th className="px-3 py-2 font-medium">Tồn theo đề xuất (kg)</th>
            </tr>
          </thead>
          <tbody>
            {projection.days.map((d) => (
              <tr key={d.date} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-3 py-1 text-left">{formatDate(d.date)}</td>
                <td className="px-3 py-1">{d.plannedKg ? formatKg(d.plannedKg) : ''}</td>
                <td className="px-3 py-1">{d.inTransitKg ? formatKg(d.inTransitKg) : ''}</td>
                <td className="px-3 py-1 text-violet-700 dark:text-violet-300">{d.suggestedKg ? formatKg(d.suggestedKg) : ''}</td>
                <td className={`px-3 py-1 ${STATE_CLASS[d.state1]}`}>{formatKg(d.stock1Kg)}</td>
                <td className={`px-3 py-1 ${STATE_CLASS[d.state2]}`}>{formatKg(d.stock2Kg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
