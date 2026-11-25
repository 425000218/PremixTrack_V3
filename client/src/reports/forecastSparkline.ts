// Hình học của đường biến động (sparkline) ở mỗi dòng R4 (AC-RPT-04.4). Chỉ ĐỔI TỌA ĐỘ để vẽ, không tính nghiệp vụ (AC-RPT-00.10): các điểm vẽ từ cũ (trái)
// sang mới (phải) qua các lần nạp đang hiển thị; lần nạp không có dòng thì KHÔNG có điểm và đường đứt chỗ đó, không nội suy (BR-79, BR-56).
// Hàm thuần, không import React, để test nạp thẳng (server/tests/unit/forecastSparkline.test.ts).

export interface SparkPoint {
  x: number;
  y: number;
  /** Điểm của bản mới nhất có số (chấm cuối nổi bật). */
  last: boolean;
  /** Chỉ số của điểm trong `cells` (thứ tự cột của API, mới nhất trước) để gắn ngày nạp vào chú thích khi rê chuột. */
  index: number;
}

export interface SparkGeometry {
  /** Mỗi đoạn liền (không bị ô trống ngắt) là một dãy điểm; đoạn một điểm chỉ vẽ chấm. */
  segments: SparkPoint[][];
  /** Chuỗi `d` của <path> cho các đoạn có từ hai điểm; '' khi không có. */
  path: string;
  /** Mọi điểm theo thứ tự cũ → mới (để vẽ chấm). */
  points: SparkPoint[];
}

const fix = (n: number) => n.toFixed(1);

/**
 * `cells` theo thứ tự cột của bảng (mới nhất trước, null = không có dòng). Trả null khi không có điểm nào (hiện "—").
 * Chiều cao theo khoảng min–max của chính dòng; mọi điểm bằng nhau → đường nằm giữa.
 */
export function sparkGeometry(cells: readonly (number | null)[], width: number, height: number, pad = 4): SparkGeometry | null {
  const ordered = [...cells].reverse(); // cũ → mới
  const values = ordered.filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  // Không dùng Math.*: thư mục reports/ cấm hàm số học để không lẫn phép tính nghiệp vụ (reportsUi.test.ts, AC-RPT-00.10); chỉ tìm khoảng để chia trục dọc.
  let min = values[0];
  let max = values[0];
  for (const v of values) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min;
  const step = ordered.length > 1 ? (width - pad * 2) / (ordered.length - 1) : 0;
  const lastIndex = ordered.map((v) => v !== null).lastIndexOf(true);
  const segments: SparkPoint[][] = [];
  const points: SparkPoint[] = [];
  let current: SparkPoint[] = [];
  ordered.forEach((v, i) => {
    if (v === null) {
      if (current.length > 0) segments.push(current);
      current = [];
      return;
    }
    const y = span === 0 ? height / 2 : height - pad - ((v - min) / span) * (height - pad * 2);
    const p = { x: ordered.length > 1 ? pad + i * step : width / 2, y, last: i === lastIndex, index: ordered.length - 1 - i };
    current.push(p);
    points.push(p);
  });
  if (current.length > 0) segments.push(current);
  const path = segments
    .filter((s) => s.length > 1)
    .map((s) => s.map((p, i) => `${i === 0 ? 'M' : 'L'}${fix(p.x)} ${fix(p.y)}`).join(' '))
    .join(' ');
  return { segments, path, points };
}
