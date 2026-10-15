// Ngưỡng ghi đè theo cặp (FEATURE-02, BR-12, BR-12a — chủ dự án chốt 10/10/2026). Hàm thuần.
// Hợp lệ khi Critical < Warning hiệu lực < Overstock hiệu lực; trường để trống lấy cfg_System
// (Overstock lấy OverstockDays thường: nhỏ hơn hoặc bằng ngưỡng NL dùng ít nên đúng cả hai trường hợp).
// Số ngày an toàn (BR-35, TASK-031), N riêng và định mức một chuyến (BR-36a, TASK-035) cùng dòng nhưng không thuộc thứ tự ngưỡng:
// chỉ kiểm khoảng giá trị.
import type { ErrorDetail } from '../../../common/errors.js';
import type { SystemConfig, ThresholdOverride } from './thresholds.js';

/** Các số của dòng ngưỡng không thuộc thứ tự ngưỡng; null = dùng mặc định. */
export interface PairExtras {
  /** Số ngày an toàn (BR-35, DM-23). */
  safetyDays: number | null;
  /** N riêng: số ngày tiêu hao mỗi lần giao (BR-36a, DM-26). */
  deliveryDays: number | null;
  /** Định mức một chuyến, kg (BR-36a, DM-26). */
  deliveryQtyKg: number | null;
}

export const NO_EXTRAS: PairExtras = { safetyDays: null, deliveryDays: null, deliveryQtyKg: null };

/** Trần định mức một chuyến (kg): chặn số gõ nhầm quá lớn, vẫn nằm trong DECIMAL(18,0). */
export const MAX_DELIVERY_QTY_KG = 999_999_999;

const oneDecimal = (v: number) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9;
const isDays = (v: number) => Number.isFinite(v) && v > 0 && v <= 99999.9 && oneDecimal(v);
const isSafetyDays = (v: number) => Number.isFinite(v) && v >= 0 && v <= 365 && oneDecimal(v);
/** N (chung hoặc riêng): 1–365, tối đa 1 chữ số lẻ (DM-26). */
export const isDeliveryDays = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 1 && v <= 365 && oneDecimal(v);
const isDeliveryQty = (v: number) => Number.isInteger(v) && v > 0 && v <= MAX_DELIVERY_QTY_KG;

/** Dòng chỉ có số ngày an toàn hoặc lượng giao vẫn hợp lệ (DM-23, DM-26). */
export function checkThresholdOverride(config: SystemConfig, o: ThresholdOverride, extras: PairExtras = NO_EXTRAS): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  const noExtras = extras.safetyDays === null && extras.deliveryDays === null && extras.deliveryQtyKg === null;
  if (o.warningDays === null && o.overstockDays === null && noExtras) {
    return [{ message: 'Cần ít nhất một giá trị (Warning, Overstock, số ngày an toàn, N riêng hoặc định mức một chuyến)' }];
  }
  if (extras.safetyDays !== null && !isSafetyDays(extras.safetyDays)) {
    details.push({ field: 'safetyDays', message: 'Số ngày an toàn từ 0 đến 365, tối đa 1 chữ số lẻ (BR-35)' });
  }
  if (extras.deliveryDays !== null && !isDeliveryDays(extras.deliveryDays)) {
    details.push({ field: 'deliveryDays', message: 'N riêng từ 1 đến 365 ngày, tối đa 1 chữ số lẻ (BR-36a)' });
  }
  if (extras.deliveryQtyKg !== null && !isDeliveryQty(extras.deliveryQtyKg)) {
    details.push({ field: 'deliveryQtyKg', message: 'Định mức một chuyến là số kg nguyên > 0 (BR-36a)' });
  }
  if (o.warningDays !== null && !isDays(o.warningDays)) details.push({ field: 'warningDays', message: 'Số ngày > 0, tối đa 1 chữ số lẻ' });
  if (o.overstockDays !== null && !isDays(o.overstockDays)) details.push({ field: 'overstockDays', message: 'Số ngày > 0, tối đa 1 chữ số lẻ' });
  if (details.length > 0) return details;
  if (o.warningDays === null && o.overstockDays === null) return details; // không có ngưỡng: không xét thứ tự

  const warning = o.warningDays ?? config.warningDays;
  const overstock = o.overstockDays ?? config.overstockDays;
  if (!(config.criticalDays < warning)) {
    details.push({ field: 'warningDays', message: `Warning phải lớn hơn Critical chung (${config.criticalDays}) (BR-12a)` });
  }
  if (!(warning < overstock)) {
    details.push({
      field: o.overstockDays !== null ? 'overstockDays' : 'warningDays',
      message: `Warning (${warning}) phải nhỏ hơn Overstock (${overstock}) (BR-12)`,
    });
  }
  return details;
}

export interface PairOverride extends ThresholdOverride, PairExtras {
  factoryCode: string;
  materialCode: string;
}

/** Các ghi đè sẽ sai thứ tự nếu áp `config` mới (BR-12b: chặn lưu cfg_System). Dòng không có Warning/Overstock không bị xét. */
export function findThresholdConflicts<T extends PairOverride>(config: SystemConfig, overrides: readonly T[]): T[] {
  return overrides.filter((o) => checkThresholdOverride(config, o, o).length > 0);
}
