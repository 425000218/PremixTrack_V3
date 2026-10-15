// Quy tắc file Forecast (RM Usage): nhu cầu một tháng, nhiều version mỗi tháng (BR-15b, Q-016).
// Nhà máy tra theo Mã nhà máy (Q-020), NL theo Item code (Q-021); mã lạ → lỗi dòng (BR-21). Hàm thuần.
import { isoDate } from './dates.js';
import { roundKg } from './quantity.js';
import { pairKey, type ReferenceData } from './referenceData.js';
import type { RowIssue } from './rowIssue.js';

/** Một ô nhu cầu đã đọc (ô rỗng không tạo dòng). */
export interface ForecastRow {
  sheet: string;
  row: number;
  /** Tiêu đề cột nhà máy, để báo lỗi. */
  column: string;
  factoryCode: string;
  materialCode: string;
  /** kg, có thể có số lẻ. */
  qty: number;
}

export interface ForecastRecord {
  factoryId: number;
  materialId: number;
  qtyKg: number;
}

export interface ForecastVersion {
  /** Ngày lập file = ngày version, YYYY-MM-DD. */
  versionDate: string;
  /** Tuần trong tên file (DM-16). */
  week: number;
}

/** `Week 40 2026 Logistic constraints & RM usages 02102026.xlsx` → ngày lập 2026-10-02, tuần 40. */
export function forecastVersionFromFileName(fileName: string): ForecastVersion | null {
  const m = /week\s*(\d{1,2})\b.*?(\d{2})(\d{2})(\d{4})(?!\d)/i.exec(fileName);
  if (!m) return null;
  const week = Number(m[1]);
  const versionDate = isoDate(Number(m[4]), Number(m[3]), Number(m[2]));
  if (!versionDate || week < 1 || week > 53) return null;
  return { versionDate, week };
}

/**
 * Tháng của nhu cầu (ngày 1 của tháng). Mặc định: tháng chứa ngày lập; người nạp đổi được bằng `YYYY-MM`
 * (Q-007, chủ dự án chốt 09/10/2026: file gửi cuối tháng có thể là nhu cầu tháng sau). Sai định dạng → null.
 */
export function forecastPeriodMonth(versionDate: string, override: string | null): string | null {
  if (override === null || override.trim() === '') return `${versionDate.slice(0, 7)}-01`;
  const m = /^(\d{4})-(\d{2})(?:-01)?$/.exec(override.trim());
  if (!m) return null;
  return isoDate(Number(m[1]), Number(m[2]), 1);
}

export const FORECAST_PAIR_NOT_IN_MASTER = 'PAIR_NOT_IN_MASTER';

export interface ForecastResolution {
  records: ForecastRecord[];
  errors: RowIssue[];
  warnings: RowIssue[];
}

export function resolveForecastRows(rows: ForecastRow[], ref: ReferenceData): ForecastResolution {
  const records: ForecastRecord[] = [];
  const errors: RowIssue[] = [];
  const warnings: RowIssue[] = [];
  const seen = new Map<string, number>();
  const badFactories = new Set<string>();

  for (const r of rows) {
    const at = { sheet: r.sheet, row: r.row, column: r.column };
    const factoryId = ref.factoryIdByCode.get(r.factoryCode.toUpperCase());
    if (factoryId === undefined) {
      // Báo một lần mỗi cột nhà máy, không lặp lại ở từng dòng
      if (!badFactories.has(r.factoryCode)) {
        badFactories.add(r.factoryCode);
        errors.push({ sheet: r.sheet, column: r.column, message: `Mã nhà máy "${r.factoryCode}" không có trong danh mục` });
      }
      continue;
    }
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (materialId === undefined) {
      errors.push({ ...at, message: `Mã NL "${r.materialCode}" không có trong danh mục` });
      continue;
    }
    if (r.qty < 0) {
      errors.push({ ...at, message: `Nhu cầu âm (${r.qty}) không được nạp` });
      continue;
    }
    const key = pairKey(factoryId, materialId);
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push({ ...at, message: `Trùng NL "${r.materialCode}" với dòng ${first}` });
      continue;
    }
    seen.set(key, r.row);
    if (!ref.plantItemPairs.has(key)) {
      warnings.push({ ...at, message: `Cặp ${r.factoryCode}–${r.materialCode} không có trong Plant Items (vẫn nạp)` });
    }
    records.push({ factoryId, materialId, qtyKg: roundKg(r.qty) });
  }
  return { records, errors, warnings };
}
