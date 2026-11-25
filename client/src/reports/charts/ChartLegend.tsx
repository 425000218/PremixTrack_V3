// Chú giải dùng chung của hai biểu đồ Báo cáo (AC-RPT-00.12): rê chuột hoặc focus bàn phím vào một mục thì các chuỗi khác mờ đi, rời ra thì trả lại.
// Mỗi mục là một <button> nên Tab tới được; không phân biệt chỉ bằng màu vì mục luôn ghi tên chuỗi. Màu lấy từ payload của Recharts (đã là biến --chart-*).
import { useState } from 'react';
import { CHART_AXIS } from './chartColors';

/** Độ mờ của chuỗi không được chọn. */
export const DIM_OPACITY = 0.15;

/** Trạng thái chuỗi đang nhấn mạnh (khóa dữ liệu `s0`, `s1`…); null = không chuỗi nào, mọi chuỗi rõ như thường. */
export function useSeriesHighlight() {
  const [active, setActive] = useState<string | null>(null);
  return { active, setActive, opacityOf: (dataKey: string) => (active === null || active === dataKey ? 1 : DIM_OPACITY) };
}

interface LegendEntry {
  value?: unknown;
  color?: string;
  dataKey?: unknown;
}

interface ChartLegendProps {
  payload?: readonly LegendEntry[];
  kind: 'bar' | 'line';
  /** Khóa dữ liệu của các chuỗi nét đứt (đường dự báo): swatch vẽ nét đứt. */
  dashedKeys?: ReadonlySet<string>;
  onActivate: (dataKey: string | null) => void;
}

export function ChartLegend({ payload = [], kind, dashedKeys, onActivate }: ChartLegendProps) {
  return (
    <ul className="m-0 flex list-none flex-wrap justify-center gap-x-1 gap-y-0.5 p-0 pt-2 text-xs">
      {payload.map((e) => {
        const key = String(e.dataKey);
        const dashed = dashedKeys?.has(key);
        return (
          <li key={key}>
            <button
              type="button"
              onMouseEnter={() => onActivate(key)}
              onMouseLeave={() => onActivate(null)}
              onFocus={() => onActivate(key)}
              onBlur={() => onActivate(null)}
              className="flex items-center gap-1.5 rounded-control px-1.5 py-0.5 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
              style={{ color: CHART_AXIS }}
            >
              {kind === 'bar' ? (
                <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ backgroundColor: e.color }} />
              ) : (
                <span
                  aria-hidden="true"
                  className={`w-4 shrink-0 border-t-2 ${dashed ? 'border-dashed' : 'border-solid'}`}
                  style={{ borderTopColor: e.color }}
                />
              )}
              {String(e.value)}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
