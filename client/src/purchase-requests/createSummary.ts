// Tóm tắt các dòng sắp tạo đề nghị mua (hộp xác nhận ở tab Gợi ý, AC-SUP-07.5). Hàm thuần: chỉ gộp số liệu người dùng đã chọn,
// không tính lại lượng gợi ý (do server tính). Chạy được ở test của server (client chưa có bộ chạy test riêng).
export interface SummaryLine {
  factoryCode: string;
  materialCode: string;
  materialName: string;
  qtyKg: number;
  /** Tên NCC đã chọn; null = chưa chọn NCC. */
  supplierName: string | null;
}

export interface SummaryGroup {
  /** Mã nhà máy hoặc tên NCC; null (chỉ ở nhóm NCC) = chưa chọn NCC. */
  key: string | null;
  lineCount: number;
  totalKg: number;
}

export interface CreateSummary {
  lineCount: number;
  totalKg: number;
  byFactory: SummaryGroup[];
  bySupplier: SummaryGroup[];
}

function group(lines: SummaryLine[], keyOf: (l: SummaryLine) => string | null): SummaryGroup[] {
  const map = new Map<string | null, SummaryGroup>();
  for (const l of lines) {
    const k = keyOf(l);
    const g = map.get(k) ?? { key: k, lineCount: 0, totalKg: 0 };
    g.lineCount += 1;
    g.totalKg += l.qtyKg;
    map.set(k, g);
  }
  // Nhóm có tên theo thứ tự chữ; nhóm "chưa chọn NCC" (null) xếp cuối.
  return [...map.values()].sort((a, b) => (a.key === null ? 1 : b.key === null ? -1 : a.key.localeCompare(b.key)));
}

export function summarizeCreate(lines: SummaryLine[]): CreateSummary {
  return {
    lineCount: lines.length,
    totalKg: lines.reduce((s, l) => s + l.qtyKg, 0),
    byFactory: group(lines, (l) => l.factoryCode),
    bySupplier: group(lines, (l) => l.supplierName),
  };
}
