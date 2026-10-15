// Thuộc tính riêng của web trên danh mục (BR-31): chỉ PIC, số lẻ hiển thị, lead time, bật/tắt theo dõi.
// Mã, tên, Category, Nhóm… lấy từ Master Data → body có trường khác là lỗi (AC-02.01). Hàm thuần.
import type { ErrorDetail } from '../../../common/errors.js';

/** Trường không nằm trong danh sách cho phép → mỗi trường một lỗi. */
export function rejectUnknownFields(body: Record<string, unknown>, allowed: readonly string[]): ErrorDetail[] {
  return Object.keys(body)
    .filter((k) => !allowed.includes(k))
    .map((k) => ({ field: k, message: 'Không sửa được trên web (lấy từ Master Data, BR-31) hoặc không có trường này' }));
}

/** Trường bắt buộc phải có mặt trong body (giá trị null vẫn tính là có). */
export function requireFields(body: Record<string, unknown>, fields: readonly string[]): ErrorDetail[] {
  return fields.filter((f) => !(f in body)).map((f) => ({ field: f, message: 'Bắt buộc' }));
}

export interface MaterialAttributes {
  pic: string | null;
  displayDecimals: number;
}

/** PIC: chuỗi ≤ 100 ký tự, trống = null; DisplayDecimals: số nguyên 0–3. */
export function checkMaterialAttributes(body: Record<string, unknown>): { value?: MaterialAttributes; details: ErrorDetail[] } {
  const details: ErrorDetail[] = [];
  const rawPic = body.pic;
  let pic: string | null = null;
  if (rawPic !== null && rawPic !== undefined) {
    if (typeof rawPic !== 'string' || rawPic.trim().length > 100) details.push({ field: 'pic', message: 'Chuỗi tối đa 100 ký tự' });
    else pic = rawPic.trim() || null;
  }
  const d = body.displayDecimals;
  if (typeof d !== 'number' || !Number.isInteger(d) || d < 0 || d > 3) details.push({ field: 'displayDecimals', message: 'Số nguyên 0–3' });
  return details.length > 0 ? { details } : { value: { pic, displayDecimals: d as number }, details };
}

/** LeadTimeDays: số nguyên 0–365 hoặc null (chưa có). */
export function checkLeadTime(v: unknown): { value?: number | null; details: ErrorDetail[] } {
  if (v === null) return { value: null, details: [] };
  if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 365) return { value: v, details: [] };
  return { details: [{ field: 'leadTimeDays', message: 'Số nguyên 0–365 hoặc để trống' }] };
}
