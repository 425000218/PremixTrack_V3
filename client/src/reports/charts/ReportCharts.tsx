// Hai biểu đồ dùng chung của trang Báo cáo (Gói M15 bước B1): cột chồng (R1, R2, R3) và đường (R4, R5 xu hướng).
// Chỉ vẽ khối `chart` của API: kỳ, chuỗi, điểm đã tính sẵn ở server (AC-RPT-00.10). Màu từ biến vai trò (chartColors.ts),
// chú giải ghi tên từng chuỗi, chú thích khi rê chuột ghi tên chuỗi và "kỳ không trọn" (không phân biệt chỉ bằng màu, AC-RPT-00.9);
// `accessibilityLayer` cho phép Tab tới biểu đồ và đọc chú thích bằng phím mũi tên.
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useI18n } from '../../i18n';
import { CHART_AXIS, CHART_GRID, CHART_LINE, CHART_SURFACE, CHART_TEXT, seriesColor } from './chartColors';
import { seriesDataKey, toChartRows, type ChartRow } from './chartData';
import { ChartFrame, type ChartFrameProps } from './ChartFrame';
import { ChartLegend, useSeriesHighlight } from './ChartLegend';

type ChartProps = Omit<ChartFrameProps, 'kind' | 'children'>;

const AXIS_TICK = { fill: CHART_AXIS, fontSize: 12 };
const TOOLTIP_STYLE = { backgroundColor: CHART_SURFACE, border: `1px solid ${CHART_LINE}`, borderRadius: 8, color: CHART_TEXT, fontSize: 12 };
/** Chú giải là ChartLegend dùng chung (chữ màu trục, không lấy màu chuỗi; thứ tự giữ theo API, "Khác" ở cuối); rê hoặc focus một mục làm chuỗi khác mờ đi (AC-RPT-00.12). */

/**
 * Trục ngang: nhãn NGẮN của từng kỳ (`short` do API tính), hiện đủ mọi kỳ (interval 0). Từ `TILT_FROM` kỳ trở lên nghiêng nhãn 45° để không đè nhau ở khung hẹp
 * (13 kỳ ở 375 px); nhãn đầy đủ vẫn ở chú thích khi rê chuột và văn bản thay thế (ChartFrame).
 */
const TILT_FROM = 7;
/** Quá `THIN_FROM` kỳ thì hiện cách một nhãn, quá gấp đôi thì cách ba nhãn (kỳ ngày của khoảng dài), để không đè nhau ở 375 px; điểm dữ liệu vẫn đủ. */
const THIN_FROM = 14;
function periodAxis(count: number) {
  return count >= TILT_FROM
    ? { tick: AXIS_TICK, interval: count > 2 * THIN_FROM ? 3 : count > THIN_FROM ? 1 : 0, angle: -45, textAnchor: 'end' as const, height: 48, tickMargin: 4 }
    : { tick: AXIS_TICK, interval: 0, height: 30 };
}

/** Nhãn kỳ của chú thích: nhãn từ API, thêm chữ "kỳ không trọn" khi khoảng cắt ngang kỳ (BR-74). */
function usePeriodLabel() {
  const { t } = useI18n();
  return (_: unknown, payload: readonly { payload?: ChartRow }[]) => {
    const row = payload[0]?.payload;
    if (!row) return '';
    return row.partial ? `${row.label} (${t.reports.chart.partialPeriod})` : row.label;
  };
}

export function StackedBarChart(props: ChartProps) {
  const { fmt } = useI18n();
  const format = props.formatValue ?? fmt.kg;
  const rows = toChartRows(props.chart);
  const periodLabel = usePeriodLabel();
  const hl = useSeriesHighlight();
  return (
    <ChartFrame {...props} kind="stackedBar">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} accessibilityLayer margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          <XAxis dataKey="short" stroke={CHART_GRID} {...periodAxis(rows.length)} />
          <YAxis tick={AXIS_TICK} stroke={CHART_GRID} tickFormatter={(v: number) => format(v)} width={72} />
          <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={periodLabel} formatter={(v) => (typeof v === 'number' ? format(v) : String(v ?? ''))} cursor={{ fill: CHART_GRID }} />
          <Legend itemSorter={null} content={(l) => <ChartLegend payload={l.payload} kind="bar" onActivate={hl.setActive} />} />
          {props.chart.series.map((s, i) => (
            <Bar key={s.key} dataKey={seriesDataKey(i)} name={s.label} stackId="stack" fill={seriesColor(i, s.key)} fillOpacity={hl.opacityOf(seriesDataKey(i))} isAnimationActive={false} />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}

/**
 * Màu của chuỗi thứ i: chuỗi nét đứt (đường dự báo, khóa "<khóa chuỗi gốc>:forecast") dùng MÀU của chuỗi gốc để nhìn ra cặp thật và dự báo
 * của cùng một nhà máy (AC-RPT-03.3); không phân biệt chỉ bằng màu vì nét đứt và chú giải đã ghi tên.
 */
function colorOfSeries(series: ChartProps['chart']['series'], i: number): string {
  const s = series[i];
  const base = s.dashed ? series.findIndex((o) => o.key === s.key.split(':')[0]) : -1;
  return seriesColor(base >= 0 ? base : i, s.key);
}

/**
 * `connectNulls`: nối qua kỳ không có điểm của chuỗi (R4: nhà máy không có file ở một phiên bản thì đường vẫn nối hai phiên bản của chính nó);
 * mặc định false (R5 không nội suy ngày chốt thiếu, AC-RPT-05.4).
 */
export function TrendLineChart(props: ChartProps & { connectNulls?: boolean }) {
  const { fmt } = useI18n();
  const format = props.formatValue ?? fmt.kg;
  const rows = toChartRows(props.chart);
  const periodLabel = usePeriodLabel();
  const hl = useSeriesHighlight();
  const dashedKeys = new Set(props.chart.series.flatMap((s, i) => (s.dashed ? [seriesDataKey(i)] : [])));
  return (
    <ChartFrame {...props} kind="line">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} accessibilityLayer margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
          <CartesianGrid stroke={CHART_GRID} vertical={false} />
          {/* padding: điểm đầu, cuối không dính mép khung nên nhãn kỳ ngoài cùng không bị cắt (ít kỳ như 2 ngày chốt). */}
          <XAxis dataKey="short" stroke={CHART_GRID} padding={{ left: 24, right: 24 }} {...periodAxis(rows.length)} />
          <YAxis tick={AXIS_TICK} stroke={CHART_GRID} tickFormatter={(v: number) => format(v)} width={72} />
          <Tooltip contentStyle={TOOLTIP_STYLE} labelFormatter={periodLabel} formatter={(v) => (typeof v === 'number' ? format(v) : String(v ?? ''))} />
          <Legend itemSorter={null} content={(l) => <ChartLegend payload={l.payload} kind="line" dashedKeys={dashedKeys} onActivate={hl.setActive} />} />
          {props.chart.series.map((s, i) => (
            <Line
              key={s.key}
              dataKey={seriesDataKey(i)}
              name={s.label}
              stroke={colorOfSeries(props.chart.series, i)}
              strokeOpacity={hl.opacityOf(seriesDataKey(i))}
              strokeWidth={2}
              strokeDasharray={s.dashed ? '6 4' : undefined}
              dot={s.dashed ? false : { r: 3, fill: colorOfSeries(props.chart.series, i), fillOpacity: hl.opacityOf(seriesDataKey(i)), strokeOpacity: hl.opacityOf(seriesDataKey(i)) }}
              connectNulls={props.connectNulls ?? false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </ChartFrame>
  );
}
