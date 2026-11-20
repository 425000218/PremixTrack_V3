// Nhóm "Khác" của biểu đồ (BR-77; dùng chung R2, R5): giữ tối đa 8 chuỗi có tổng lớn nhất trong cả khoảng đang lọc,
// bằng nhau thì khóa (mã NCC) tăng dần; các chuỗi còn lại cộng vào một chuỗi "Khác". Chỉ áp cho biểu đồ: bảng luôn đủ từng dòng.
// Hàm thuần, hàm DUY NHẤT chọn chuỗi (BR-77): giao diện không tự gộp (AC-RPT-00.10).

export const MAX_SERIES = 8;
/** Khóa của chuỗi "Khác" (không trùng mã NCC vì mã NCC không bắt đầu bằng "__"). */
export const OTHER_SERIES_KEY = '__other__';

export interface SeriesTotal {
  key: string;
  total: number;
}

export interface TopSeriesResult {
  /** Khóa chuỗi được giữ, theo tổng giảm dần (bằng nhau: khóa tăng dần). */
  kept: string[];
  /** Khóa bị gộp vào "Khác"; rỗng khi có từ `max` chuỗi trở xuống. */
  others: string[];
  /** Tổng của chuỗi "Khác"; null khi không có chuỗi "Khác". */
  otherTotal: number | null;
}

/** So khóa kiểu mã (chuỗi) không phụ thuộc ngôn ngữ máy: "S08" < "S09". */
const byKey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Chọn chuỗi giữ lại và chuỗi gộp "Khác" (AC-RPT-02.3). Khóa trùng được cộng dồn trước khi xếp. */
export function topSeries(totals: readonly SeriesTotal[], max: number = MAX_SERIES): TopSeriesResult {
  const sum = new Map<string, number>();
  for (const t of totals) sum.set(t.key, (sum.get(t.key) ?? 0) + t.total);
  const ordered = [...sum.entries()].sort((a, b) => b[1] - a[1] || byKey(a[0], b[0]));
  if (ordered.length <= max) return { kept: ordered.map(([k]) => k), others: [], otherTotal: null };
  const rest = ordered.slice(max);
  return {
    kept: ordered.slice(0, max).map(([k]) => k),
    others: rest.map(([k]) => k),
    otherTotal: rest.reduce((s, [, v]) => s + v, 0),
  };
}

/** Khóa chuỗi trên biểu đồ của một dòng: chính khóa đó nếu được giữ, ngược lại OTHER_SERIES_KEY. */
export function seriesKeyFor(key: string, result: Pick<TopSeriesResult, 'kept'>): string {
  return result.kept.includes(key) ? key : OTHER_SERIES_KEY;
}
