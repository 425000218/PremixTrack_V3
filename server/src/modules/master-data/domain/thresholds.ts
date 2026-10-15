// Ngưỡng cảnh báo hiệu lực của một cặp (nhà máy, NL): nơi duy nhất quyết định ngưỡng (FEATURE-02, BR-10, BR-12).

export const PO_AGE_REFERENCES = ['SNAPSHOT', 'TODAY'] as const;
/** Mốc tính tuổi PO (BR-19c): ngày chốt C đang xem, hoặc hôm nay (APP_TIMEZONE). */
export type PoAgeReference = (typeof PO_AGE_REFERENCES)[number];

/** Một dòng cfg_System. */
export interface SystemConfig {
  standardMonthDays: number;
  criticalDays: number;
  warningDays: number;
  overstockDays: number;
  overstockDaysLowUsage: number;
  lowUsageKgPerMonth: number;
  minActiveDays: number;
  actualWindowDays: number;
  /** Ngưỡng tuổi "PO trễ hạn nhận" (tháng dương lịch, 1–24; BR-19c, DM-25). */
  poLateMonths: number;
  poAgeReference: PoAgeReference;
  /** N chung: số ngày tiêu hao mỗi lần giao (1–365, 1 chữ số lẻ; BR-36a, DM-26). */
  deliveryDays: number;
  /** Lượng mặc định một lần giao hàng xá, kg nguyên > 0 (BR-36a, DM-26). */
  bulkDeliveryKg: number;
}

/** Dòng cfg_Stock_Threshold của cặp; trường null = dùng mặc định. */
export interface ThresholdOverride {
  warningDays: number | null;
  overstockDays: number | null;
}

export interface Thresholds {
  criticalDays: number;
  warningDays: number;
  overstockDays: number;
  /** DEFAULT: mặc định; LOW_USAGE: ngưỡng Overstock của NL dùng ít; OVERRIDE: có ghi đè của cặp. */
  source: 'DEFAULT' | 'LOW_USAGE' | 'OVERRIDE';
}

/**
 * monthlyUsageKg: lượng dùng một tháng để xét "dùng ít" (< LowUsageKgPerMonth → Overstock = OverstockDaysLowUsage).
 * Cơ sở của lượng này do nơi gọi chọn (Q-011). Ghi đè Overstock của cặp được ưu tiên hơn ngưỡng "dùng ít" (tạm).
 */
export function resolveThresholds(config: SystemConfig, override: ThresholdOverride | null, monthlyUsageKg: number): Thresholds {
  const lowUsage = monthlyUsageKg < config.lowUsageKgPerMonth;
  const warningDays = override?.warningDays ?? config.warningDays;
  const overstockDays = override?.overstockDays ?? (lowUsage ? config.overstockDaysLowUsage : config.overstockDays);
  const hasOverride = override !== null && (override.warningDays !== null || override.overstockDays !== null);
  return {
    criticalDays: config.criticalDays,
    warningDays,
    overstockDays,
    source: hasOverride ? 'OVERRIDE' : lowUsage ? 'LOW_USAGE' : 'DEFAULT',
  };
}

export interface SafetyDays {
  safetyDays: number;
  /** PAIR: số của cặp trong cfg_Stock_Threshold; DEFAULT: CriticalDays của cfg_System. */
  source: 'PAIR' | 'DEFAULT';
}

/** BR-35: số ngày an toàn hiệu lực của cặp; null (để trống hoặc không có dòng) → CriticalDays. */
export function resolveSafetyDays(config: SystemConfig, pairSafetyDays: number | null): SafetyDays {
  return pairSafetyDays === null
    ? { safetyDays: config.criticalDays, source: 'DEFAULT' }
    : { safetyDays: pairSafetyDays, source: 'PAIR' };
}

/** Lượng giao ghi đè của cặp trong cfg_Stock_Threshold (DM-26); null = không ghi đè. */
export interface DeliveryOverride {
  deliveryDays: number | null;
  deliveryQtyKg: number | null;
}

/** PAIR_QTY: định mức cặp; PAIR_DAYS: d × N riêng; BULK_DEFAULT: mặc định hàng xá; DEFAULT_DAYS: d × N chung. */
export type DeliveryUnitSource = 'PAIR_QTY' | 'PAIR_DAYS' | 'BULK_DEFAULT' | 'DEFAULT_DAYS';

export interface DeliveryUnit {
  /** Lượng một chuyến U (kg). */
  unitKg: number;
  source: DeliveryUnitSource;
  /** N đã dùng (nguồn PAIR_DAYS, DEFAULT_DAYS); null với nguồn khác. */
  days: number | null;
}

/** Hàng xá tính theo ngày tiêu hao làm tròn lên bội số 1 tấn (Q-046). */
export const BULK_ROUND_KG = 1000;

/** Làm tròn lên bội số `step`; thương gom 6 chữ số trước (357 / 20 = 17,85 → 18; 360,0000001 / 20 không thành 19). */
const roundUpTo = (kg: number, step: number) => Math.ceil(Math.round((kg / step) * 1e6) / 1e6) * step;

/**
 * BR-36a: lượng một chuyến U của cặp, lấy nguồn đầu tiên có: định mức cặp → N riêng → mặc định hàng xá → N chung.
 * `bagKg` null = hàng xá; `dailyKg` = tiêu hao/ngày d của C (số chưa làm tròn).
 */
export function resolveDeliveryUnit(config: SystemConfig, pair: DeliveryOverride | null, bagKg: number | null, dailyKg: number): DeliveryUnit {
  if (pair?.deliveryQtyKg != null) return { unitKg: pair.deliveryQtyKg, source: 'PAIR_QTY', days: null };
  const step = bagKg ?? BULK_ROUND_KG;
  if (pair?.deliveryDays != null) return { unitKg: roundUpTo(dailyKg * pair.deliveryDays, step), source: 'PAIR_DAYS', days: pair.deliveryDays };
  if (bagKg === null) return { unitKg: config.bulkDeliveryKg, source: 'BULK_DEFAULT', days: null };
  return { unitKg: roundUpTo(dailyKg * config.deliveryDays, bagKg), source: 'DEFAULT_DAYS', days: config.deliveryDays };
}
