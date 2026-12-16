// Biểu đồ đường dự phóng tồn 28 ngày của một cặp (AC-POS-01.67, .68). Chỉ vẽ `projection` server đã tính (G3): hai đường tồn cuối ngày,
// vạch mức an toàn (khi server có ngưỡng), điểm / vùng tồn âm hoặc dưới mức an toàn theo `state1`, `state2` của server.
// Nằm trong reports/charts/ vì Recharts chỉ được import ở thư mục này (AC-RPT-00.11, rollback một chỗ). Tải riêng bằng React.lazy từ ProjectionSection để Recharts không vào gói chính. Màu chỉ từ token brand.css (--chart-*, --danger, --warning).
import { CartesianGrid, Line, LineChart, ReferenceArea, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, type TooltipContentProps } from 'recharts';
import { CHART_AXIS, CHART_GRID, CHART_LINE, CHART_SURFACE, CHART_TEXT } from './chartColors';
import type { Projection, ProjectionCellState } from '../../position/positionApi';
import { hasEvent, plannedDayOf, projectionChartStats, riskRuns, safetyLineValue, shortDate, toProjectionChartRows, type ProjectionChartRow } from '../../position/projectionChartData';
import { useDisplay } from '../../position/positionUi';
import { mondayOf } from '../../delivery-plans/weekLink';

const COLOR_SCHEDULED = 'var(--chart-1)';
const COLOR_SUGGESTED = 'var(--chart-3)';
const COLOR_NEGATIVE = 'var(--danger)';
const COLOR_BELOW = 'var(--warning)';
const AXIS_TICK = { fill: CHART_AXIS, fontSize: 11 };
const TOOLTIP_STYLE = { backgroundColor: CHART_SURFACE, border: `1px solid ${CHART_LINE}`, borderRadius: 8, color: CHART_TEXT, fontSize: 12, padding: '8px 10px' };

/** Điểm đánh dấu: tồn âm = chấm đặc đỏ; dưới mức an toàn = vòng rỗng hổ phách (khác hình, không chỉ khác màu). Ngày OK không vẽ điểm. */
function riskDot(pick: (r: ProjectionChartRow) => ProjectionCellState, size: number) {
  return function RiskDot(props: { cx?: number; cy?: number; payload?: ProjectionChartRow; index?: number }) {
    const { cx, cy, payload, index } = props;
    const s = payload ? pick(payload) : 'OK';
    if (s === 'OK' || cx === undefined || cy === undefined) return <g key={index} />;
    return s === 'NEGATIVE' ? (
      <circle key={index} cx={cx} cy={cy} r={size} fill={COLOR_NEGATIVE} stroke={CHART_SURFACE} strokeWidth={1} />
    ) : (
      <circle key={index} cx={cx} cy={cy} r={size} fill={CHART_SURFACE} stroke={COLOR_BELOW} strokeWidth={2} />
    );
  };
}
const dot1 = riskDot((r) => r.state1, 4);

/** Dấu ▲ ngày có lịch giao (AC-POS-01.117): khác hình với chấm tròn mức; ngày có rủi ro tô theo màu mức. */
const MARKER_COLOR: Record<ProjectionCellState, string> = { OK: COLOR_SCHEDULED, BELOW_SAFETY: COLOR_BELOW, NEGATIVE: COLOR_NEGATIVE };
function planMarker(state: ProjectionCellState) {
  return function PlanMarker({ cx, cy }: { cx?: number; cy?: number }) {
    if (cx === undefined || cy === undefined) return <g />;
    return <polygon data-plan-marker points={`${cx},${cy - 7} ${cx + 7},${cy + 5} ${cx - 7},${cy + 5}`} fill={MARKER_COLOR[state]} stroke={CHART_SURFACE} strokeWidth={1.5} style={{ cursor: 'pointer' }} />;
  };
}
const dot2 = riskDot((r) => r.state2, 3);

function useTooltipContent(clickable: boolean) {
  const { t, kg, date } = useDisplay();
  const c = t.position.projection.chart;
  return function ProjectionTooltip({ active, payload }: TooltipContentProps) {
    const row = active ? (payload?.[0]?.payload as ProjectionChartRow | undefined) : undefined;
    if (!row) return null;
    return (
      <div style={TOOLTIP_STYLE}>
        <div className="font-semibold">{date(row.date)}</div>
        <div className="mt-1 flex flex-col gap-0.5">
          <span>
            <span style={{ color: COLOR_SCHEDULED }} aria-hidden="true">━</span> {c.scheduled}: {c.stockLine(kg(row.stock1), c.state[row.state1])}
          </span>
          <span>
            <span style={{ color: COLOR_SUGGESTED }} aria-hidden="true">┅</span> {c.suggested}: {c.stockLine(kg(row.stock2), c.state[row.state2])}
          </span>
        </div>
        {hasEvent(row) && (
          <ul className="m-0 mt-1 list-none border-t p-0 pt-1" style={{ borderColor: CHART_LINE }}>
            {row.plannedKg !== 0 && <li>{c.eventPlanned(kg(row.plannedKg))}</li>}
            {row.inTransitKg !== 0 && <li>{c.eventInTransit(kg(row.inTransitKg))}</li>}
            {row.suggestedKg !== 0 && <li>{c.eventSuggested(kg(row.suggestedKg))}</li>}
          </ul>
        )}
        {clickable && row.plannedKg !== 0 && <div className="mt-1 font-medium">{c.openPlanHint(shortDate(mondayOf(row.date)))}</div>}
      </div>
    );
  };
}

/** `onDayClick` (chỉ chi tiết cặp truyền, AC-POS-01.107, .115): bấm ngày có kế hoạch giao. Bàn phím đi bằng liên kết ở bảng dự phóng. */
export default function ProjectionChart({ projection, compact, onDayClick }: { projection: Projection; compact: boolean; onDayClick?: (date: string) => void }) {
  const { t, fmt, kg, date } = useDisplay();
  const c = t.position.projection.chart;
  const rows = toProjectionChartRows(projection.days);
  const safety = safetyLineValue(projection.safetyKg);
  const stats = projectionChartStats(rows);
  const Content = useTooltipContent(onDayClick !== undefined);
  const alt = c.alt({
    days: stats.days,
    from: rows.length > 0 ? date(rows[0].date) : '',
    to: rows.length > 0 ? date(rows[rows.length - 1].date) : '',
    negative1: stats.negative1,
    below1: stats.below1,
    negative2: stats.negative2,
    below2: stats.below2,
    lowest: stats.lowest1 ? { date: date(stats.lowest1.date), kg: kg(stats.lowest1.kg) } : null,
    safety: safety === null ? null : kg(safety),
  });
  const runs1 = riskRuns(rows, 1);
  // Chỉ chi tiết cặp truyền `onDayClick`; nơi khác không có dấu và không có mục chú thích (AC-POS-01.117, .118).
  const markers = onDayClick ? rows.filter((r) => r.plannedKg !== 0) : [];
  return (
    <figure className="m-0 flex min-w-0 flex-col gap-1">
      <div role="img" aria-label={alt} className="w-full min-w-0" style={{ height: compact ? 160 : 240 }} data-testid="projection-chart">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={rows}
            accessibilityLayer
            margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
            onClick={
              onDayClick &&
              ((state) => {
                const day = plannedDayOf(rows, state.activeLabel);
                if (day) onDayClick(day);
              })
            }
          >
            <CartesianGrid stroke={CHART_GRID} vertical={false} />
            {runs1.map((r) => (
              <ReferenceArea key={`${r.from}-${r.state}`} x1={r.from} x2={r.to} fill={r.state === 'NEGATIVE' ? COLOR_NEGATIVE : COLOR_BELOW} fillOpacity={0.12} stroke="none" ifOverflow="hidden" />
            ))}
            <XAxis dataKey="date" tick={AXIS_TICK} stroke={CHART_GRID} tickFormatter={(d: string) => rows.find((r) => r.date === d)?.short ?? d} interval="preserveStartEnd" minTickGap={compact ? 18 : 24} />
            <YAxis tick={AXIS_TICK} stroke={CHART_GRID} tickFormatter={(v: number) => fmt.int(v)} width={compact ? 44 : 56} />
            <ReferenceLine y={0} stroke={CHART_AXIS} strokeWidth={1} />
            {safety !== null && <ReferenceLine y={safety} stroke={COLOR_BELOW} strokeDasharray="4 3" strokeWidth={1.5} ifOverflow="extendDomain" />}
            <Tooltip content={Content} cursor={{ stroke: CHART_AXIS, strokeDasharray: '3 3' }} isAnimationActive={false} />
            <Line type="monotone" dataKey="stock1" name={c.scheduled} stroke={COLOR_SCHEDULED} strokeWidth={2} dot={dot1} activeDot={{ r: 5 }} isAnimationActive={false} />
            <Line type="monotone" dataKey="stock2" name={c.suggested} stroke={COLOR_SUGGESTED} strokeWidth={2} strokeDasharray="6 4" dot={dot2} activeDot={{ r: 5 }} isAnimationActive={false} />
            {/* Lớp riêng nằm trên mọi đường và chấm đang rê (activeDot 1200): không thì đường "Theo đề xuất" trùng điểm sẽ che dấu, rê không ra bàn tay. */}
            {markers.map((r) => (
              <ReferenceDot key={r.date} x={r.date} y={r.stock1} zIndex={1300} shape={planMarker(r.state1)} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
      <figcaption>
        <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-fg-muted">
          <li>
            <span style={{ color: COLOR_SCHEDULED }} aria-hidden="true">━</span> {c.scheduled}
          </li>
          <li>
            <span style={{ color: COLOR_SUGGESTED }} aria-hidden="true">┅</span> {c.suggested}
          </li>
          {markers.length > 0 && (
            <li>
              <span style={{ color: COLOR_SCHEDULED }} aria-hidden="true">▲</span> {c.planMarker}
            </li>
          )}
          {safety !== null && (
            <li>
              <span style={{ color: COLOR_BELOW }} aria-hidden="true">┅</span> {c.safety(kg(safety))}
            </li>
          )}
          <li>
            <span style={{ color: COLOR_NEGATIVE }} aria-hidden="true">●</span> {c.state.NEGATIVE}
          </li>
          <li>
            <span style={{ color: COLOR_BELOW }} aria-hidden="true">○</span> {c.state.BELOW_SAFETY}
          </li>
        </ul>
      </figcaption>
    </figure>
  );
}
