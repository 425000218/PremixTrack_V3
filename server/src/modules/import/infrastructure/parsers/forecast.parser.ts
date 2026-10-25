// Parser Forecast (RM Usage): ma trận nguyên liệu × nhà máy (PLAN-001 mục 2b, README bộ mock). Hàm thuần.
// - Sheet: tên chứa "usage" (không phân biệt hoa thường), không có thì sheet đầu tiên.
// - Dòng tiêu đề: dòng đầu tiên (trong 30 dòng) có ô "Total"; cột nhà máy là các ô có chữ ở GIỮA cột tên NL
//   và cột "Total" (cột Total tìm theo tên, không cố định). Mã nhà máy = từ đầu tiên của ô ("BD1 Bình" → BD1).
// - Dòng dữ liệu: cột A là mã NL dạng số; dòng Total (cột A rỗng) và chân trang bị bỏ qua.
// - Số dạng chữ kiểu châu Âu "1.234,56" hoặc số Excel; ô rỗng = không có nhu cầu (không tạo dòng).
import type { ForecastRow } from '../../domain/forecast.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { isBlankRow, text, type WorkbookRows } from './sheet-rows.js';

export interface ForecastParseResult {
  sheet: string;
  rows: ForecastRow[];
  issues: RowIssue[];
  /** Số ô (cặp nhà máy × NL) có số liệu đọc được, kể cả ô lỗi — cùng đơn vị với số dòng sẽ ghi (CK_Batch_Rows). */
  totalRows: number;
  /** Số dòng nguyên liệu của ma trận. */
  materialRows: number;
}

const MATERIAL_CODE = /^\d{4,}$/;

/** "1.234,56" → 1234.56; số Excel giữ nguyên; ô rỗng → null; không phải số → NaN. */
export function parseEuropeanNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const raw = text(value);
  if (raw === null) return null;
  if (!/^-?[\d.\s]*\d(,\d+)?$/.test(raw)) return NaN;
  return Number(raw.replace(/[.\s]/g, '').replace(',', '.'));
}

export function parseForecast(workbook: WorkbookRows): ForecastParseResult {
  const names = Object.keys(workbook);
  const sheet = names.find((n) => /usage/i.test(n)) ?? names[0] ?? '(file)';
  const rows = workbook[sheet];
  if (!rows) return { sheet, rows: [], issues: [{ sheet, message: 'File không có sheet nào' }], totalRows: 0, materialRows: 0 };

  const headerIndex = rows.slice(0, 30).findIndex((r) => (r ?? []).some((c) => text(c)?.toLowerCase() === 'total'));
  if (headerIndex < 0) {
    return { sheet, rows: [], issues: [{ sheet, message: 'Thiếu dòng tiêu đề nhà máy có cột "Total"' }], totalRows: 0, materialRows: 0 };
  }
  const header = rows[headerIndex];
  const totalCol = header.findIndex((c) => text(c)?.toLowerCase() === 'total');
  // Cột A: mã NL, cột B: tên → cột nhà máy bắt đầu từ cột C
  const factories: { col: number; code: string; title: string }[] = [];
  for (let c = 2; c < totalCol; c++) {
    const title = text(header[c]);
    if (title) factories.push({ col: c, code: title.split(/\s+/)[0], title });
  }
  if (factories.length === 0) {
    return { sheet, rows: [], issues: [{ sheet, row: headerIndex + 1, message: 'Không có cột nhà máy nào trước cột "Total"' }], totalRows: 0, materialRows: 0 };
  }

  const out: ForecastRow[] = [];
  const issues: RowIssue[] = [];
  let totalRows = 0;
  let materialRows = 0;
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    const materialCode = text(row[0]);
    if (materialCode === null || !MATERIAL_CODE.test(materialCode)) continue; // dòng Total, chân trang
    materialRows++;
    for (const f of factories) {
      const qty = parseEuropeanNumber(row[f.col]);
      if (qty === null) continue;
      totalRows++;
      if (Number.isNaN(qty)) {
        issues.push({ sheet, row: i + 1, column: f.title, message: `"${text(row[f.col])}" không phải số` });
        continue;
      }
      out.push({ sheet, row: i + 1, column: f.title, factoryCode: f.code, materialCode, qty });
    }
  }
  if (materialRows === 0) issues.push({ sheet, message: 'Không có dòng nguyên liệu nào (cột A phải là mã NL dạng số)' });
  return { sheet, rows: out, issues, totalRows, materialRows };
}
