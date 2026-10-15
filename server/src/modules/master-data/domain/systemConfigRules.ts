// Kiểm cfg_System trước khi lưu (FEATURE-02, BR-12; khoảng giá trị theo schema; TASK-034: ngưỡng, mốc tuổi PO;
// TASK-035: N chung, lượng hàng xá mỗi lần giao). Hàm thuần.
import type { ErrorDetail } from '../../../common/errors.js';
import { isDeliveryDays, MAX_DELIVERY_QTY_KG } from './thresholdRules.js';
import { PO_AGE_REFERENCES, type SystemConfig } from './thresholds.js';

export const SYSTEM_CONFIG_FIELDS: readonly (keyof SystemConfig)[] = [
  'standardMonthDays',
  'criticalDays',
  'warningDays',
  'overstockDays',
  'overstockDaysLowUsage',
  'lowUsageKgPerMonth',
  'minActiveDays',
  'actualWindowDays',
  'poLateMonths',
  'poAgeReference',
  'deliveryDays',
  'bulkDeliveryKg',
];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v);
/** DECIMAL(6,1): tối đa 1 chữ số lẻ, ≤ 99999,9. */
const isDays = (v: unknown): v is number => isNum(v) && v > 0 && v <= 99999.9 && Math.abs(v * 10 - Math.round(v * 10)) < 1e-9;

/** Trả danh sách lỗi; rỗng = hợp lệ. `input` là body đã chỉ còn đúng 12 trường (nơi gọi lọc trường lạ). */
export function checkSystemConfig(input: Record<string, unknown>): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  const v = input;
  if (!isInt(v.standardMonthDays) || v.standardMonthDays < 20 || v.standardMonthDays > 31) {
    details.push({ field: 'standardMonthDays', message: 'Số nguyên 20–31' });
  }
  for (const f of ['criticalDays', 'warningDays', 'overstockDays', 'overstockDaysLowUsage'] as const) {
    if (!isDays(v[f])) details.push({ field: f, message: 'Số ngày > 0, tối đa 1 chữ số lẻ' });
  }
  if (!isInt(v.lowUsageKgPerMonth) || v.lowUsageKgPerMonth < 0) details.push({ field: 'lowUsageKgPerMonth', message: 'Số nguyên kg ≥ 0' });
  if (!isInt(v.minActiveDays) || v.minActiveDays < 1 || v.minActiveDays > 255) details.push({ field: 'minActiveDays', message: 'Số nguyên 1–255' });
  if (!isInt(v.actualWindowDays) || v.actualWindowDays > 255 || (isInt(v.minActiveDays) && v.actualWindowDays < v.minActiveDays)) {
    details.push({ field: 'actualWindowDays', message: 'Số nguyên ≤ 255, không nhỏ hơn số ngày chạy máy tối thiểu' });
  }
  // BR-19c, DM-25
  if (!isInt(v.poLateMonths) || v.poLateMonths < 1 || v.poLateMonths > 24) details.push({ field: 'poLateMonths', message: 'Số nguyên 1–24 (tháng)' });
  if (typeof v.poAgeReference !== 'string' || !(PO_AGE_REFERENCES as readonly string[]).includes(v.poAgeReference)) {
    details.push({ field: 'poAgeReference', message: `Một trong: ${PO_AGE_REFERENCES.join(', ')}` });
  }
  // BR-36a, DM-26
  if (!isDeliveryDays(v.deliveryDays)) details.push({ field: 'deliveryDays', message: 'Số ngày 1–365, tối đa 1 chữ số lẻ' });
  if (!isInt(v.bulkDeliveryKg) || v.bulkDeliveryKg <= 0 || v.bulkDeliveryKg > MAX_DELIVERY_QTY_KG) {
    details.push({ field: 'bulkDeliveryKg', message: 'Số kg nguyên > 0' });
  }
  if (details.length > 0) return details;

  // BR-12: Critical < Warning < Overstock ≤ OverstockLowUsage
  const c = v as unknown as SystemConfig;
  if (!(c.criticalDays < c.warningDays)) details.push({ field: 'warningDays', message: 'Warning phải lớn hơn Critical (BR-12)' });
  if (!(c.warningDays < c.overstockDays)) details.push({ field: 'overstockDays', message: 'Overstock phải lớn hơn Warning (BR-12)' });
  if (!(c.overstockDays <= c.overstockDaysLowUsage)) {
    details.push({ field: 'overstockDaysLowUsage', message: 'Overstock NL dùng ít không nhỏ hơn Overstock (BR-12)' });
  }
  return details;
}
