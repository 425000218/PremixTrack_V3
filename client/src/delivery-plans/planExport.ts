// Xuất Excel kế hoạch giao đang xem (US-DEL-01): một dòng Excel = một chuyến, theo ĐÚNG những gì thấy trên lưới (kể cả nháp "Đề xuất" và ô sửa chưa lưu).
// Bản nháp chỉ có trong trình duyệt nên file dựng ở client (khác Đề nghị mua, file dựng ở server). Không thêm API; quyền là quyền xem (Q-078).
// `planExportRows` và `toSheetCells` là hàm thuần để test; `exportPlanXlsx` nạp thư viện xlsx khi bấm (không đưa vào bundle đầu).
// Chép từ planExport.ts của bản FE (TASK-050); khác: ô chữ luôn ghi kiểu chữ (AC-DEL-01.4) và có hàm thuần dựng ô để test.
import { downloadBlob } from './downloadBlob';
import type { Trip, TripStatus } from './planTrips';

export interface PlanExportLabels {
  sheet: string;
  headers: string[];
  noPo: string;
  weekdays: string[];
  status: Record<TripStatus, string>;
}

export type PlanExportCell = string | number | { date: string };

const byDayThenCode = (a: Trip, b: Trip) =>
  a.day - b.day || a.factoryCode.localeCompare(b.factoryCode) || a.materialCode.localeCompare(b.materialCode) || a.supplierCode.localeCompare(b.supplierCode);

/** Hàng tiêu đề + mỗi chuyến một hàng, xếp theo ngày, nhà máy, nguyên liệu, NCC. Ô ngày là `{ date: 'YYYY-MM-DD' }`. */
export function planExportRows(trips: Trip[], days: string[], labels: PlanExportLabels): PlanExportCell[][] {
  const body = [...trips].sort(byDayThenCode).map((t): PlanExportCell[] => [
    t.factoryCode,
    t.materialCode,
    t.materialName,
    t.supplierCode,
    t.supplierName,
    t.supplierShortName ?? '',
    t.poNumber ?? labels.noPo,
    { date: days[t.day] ?? '' },
    labels.weekdays[t.day] ?? '',
    t.tons,
    t.received,
    labels.status[t.status],
    t.note,
  ]);
  return [labels.headers, ...body];
}

export interface SheetCell {
  t: 's' | 'n';
  v: string | number;
  z?: string;
}

/** 'YYYY-MM-DD' → số ngày Excel (hệ 1900), dựng từ UTC để không lệch múi giờ. */
export const excelSerial = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 86_400_000);
};

/**
 * Đổi hàng xuất thành ô Excel: số là ô số, ngày là ô ngày (số ngày + định dạng dd/mm/yyyy), còn lại là ô CHỮ (`t: 's'`, không có `f`).
 * Chữ bắt đầu bằng `=`, `+`, `-`, `@` vì vậy hiện đúng như người dùng gõ, không thành công thức (AC-DEL-01.4).
 */
export function toSheetCells(rows: PlanExportCell[][]): SheetCell[][] {
  return rows.map((row, r) =>
    row.map((v): SheetCell => {
      if (typeof v === 'object') return v.date ? { t: 'n', v: excelSerial(v.date), z: 'dd/mm/yyyy' } : { t: 's', v: '' };
      if (typeof v === 'number') return r === 0 ? { t: 'n', v } : { t: 'n', v, z: '#,##0.0##' };
      return { t: 's', v };
    }),
  );
}

/** Tên file: `ke-hoach-giao-<yyyyMMdd của Thứ 2>.xlsx` (AC-DEL-01.1). */
export const planExportFileName = (weekStart: string) => `ke-hoach-giao-${weekStart.split('-').join('')}.xlsx`;

export async function exportPlanXlsx(trips: Trip[], days: string[], weekStart: string, labels: PlanExportLabels): Promise<void> {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet(toSheetCells(planExportRows(trips, days, labels)));
  sheet['!cols'] = [9, 12, 36, 12, 32, 16, 16, 12, 6, 14, 14, 16, 30].map((wch) => ({ wch }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, labels.sheet);
  const out = XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), planExportFileName(weekStart));
}
