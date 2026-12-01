// Khung chung của một biểu đồ báo cáo (AC-RPT-00.8, .9): tiêu đề, văn bản thay thế (role="img" + aria-label) tóm tắt loại biểu đồ,
// khoảng ngày, kiểu kỳ, số chuỗi, kỳ lớn nhất và giá trị đó lấy từ `chart.summary` của API (giao diện không tự tính), chiều cao cố định,
// rộng co theo khung (không cuộn ngang trang). Recharts chỉ được import trong thư mục charts/ này (rollback một chỗ, danh sách công nghệ dòng 23).
import { useId, type ReactNode } from 'react';
import { useI18n } from '../../i18n';
import type { ReportChartData, ReportGranularity } from './chartData';

export interface ChartRange {
  from: string;
  to: string;
  granularity: ReportGranularity;
}

export interface ChartFrameProps {
  title: string;
  kind: 'stackedBar' | 'line';
  chart: ReportChartData;
  range: ChartRange;
  /** Định dạng giá trị cho nhãn trục, chú thích, văn bản thay thế (mặc định kg). */
  formatValue?: (v: number) => string;
  height?: number;
  /** Biểu đồ đã nằm trong khối có tiêu đề: ẩn tiêu đề trùng khỏi mắt, trình đọc màn hình vẫn đọc (AC-RPT-00.9). */
  hideTitle?: boolean;
  /** Dòng ghi chú nhìn thấy được dưới tiêu đề (vd. NCC nào được tô màu). */
  note?: string;
  children: ReactNode;
}

const TIME_ZONE = 'UTC'; // ngày nghiệp vụ YYYY-MM-DD: fmt.date giữ nguyên ngày, không đổi múi giờ

export function ChartFrame({ title, kind, chart, range, formatValue, height = 280, hideTitle = false, note, children }: ChartFrameProps) {
  const { t, fmt } = useI18n();
  const titleId = useId();
  const format = formatValue ?? fmt.kg;
  const maxLabel = chart.periods.find((p) => p.key === chart.summary.maxPeriod)?.label ?? chart.summary.maxPeriod;
  const alt = t.reports.chart.alt(
    t.reports.chart.kind[kind],
    fmt.date(range.from, TIME_ZONE),
    fmt.date(range.to, TIME_ZONE),
    t.reports.chart.granularity[range.granularity],
    fmt.int(chart.series.length),
    maxLabel,
    chart.summary.maxValue === null ? null : format(chart.summary.maxValue),
  );
  return (
    <figure aria-labelledby={titleId} className="m-0 flex min-w-0 flex-col gap-2">
      <figcaption id={titleId} className={hideTitle ? 'sr-only' : 'text-sm font-semibold text-fg'}>
        {title}
      </figcaption>
      {note && <p className="text-xs text-fg-muted">{note}</p>}
      <div role="img" aria-label={alt} className="w-full min-w-0 motion-safe:[&_path]:transition-[fill-opacity,stroke-opacity] motion-safe:[&_path]:duration-150" style={{ height }}>
        {children}
      </div>
    </figure>
  );
}
