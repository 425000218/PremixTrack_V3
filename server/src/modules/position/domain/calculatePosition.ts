// Vị thế của một cặp (nhà máy, NL) tại ngày chốt C: nơi duy nhất tính tồn khả dụng, tiêu hao, DOI, ngày hết hàng,
// mức cảnh báo và số ngày được bảo vệ (FEATURE-04, DEC-04). Frontend và SQL không tính lại. Hàm thuần.
// Bản 2 (TASK-019): chặn tồn (BR-03, BR-04, BR-04a), hàng đi đường (BR-20), PO pending đúng bản của C (BR-19),
// phiếu nhận sau C chỉ hiển thị (BR-16), số ngày được bảo vệ chỉ hiển thị (BR-16a). Mức vẫn xét theo tồn khả dụng tại C.
// TASK-024: PO và PAG gộp một số "PO chưa giao" (BR-19b). TASK-034: cờ "PO trễ hạn nhận" theo tuổi PO (BR-19c, poAge.ts).
// Q-031, Q-025: tháng này dưới 3 ngày chạy máy (kể cả chưa có) → thực tế/ngày lấy thêm nhịp tháng trước (BR-07, BR-06b).
// TASK-032: số sửa tay đang áp dụng tại C thay dự báo trong BR-05 và cơ sở "dùng ít" (BR-05a); dự báo của file vẫn trả về.
import type { ForecastSource } from './forecastSelection.js';
import { addDays } from '../../import/domain/dates.js';
import { resolveThresholds, type SystemConfig, type ThresholdOverride, type Thresholds } from '../../master-data/domain/thresholds.js';
import type { ActualUsage } from './actualUsage.js';
import { isForecastNewer } from './demandOverride.js';
import { oldestLateAge, poAgeRefDate, type PoAge } from './poAge.js';

export const ALERT_LEVELS = ['NO_DEMAND', 'CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK'] as const;
export type AlertLevel = (typeof ALERT_LEVELS)[number];

export type DataWarning =
  | 'MISSING_SOH'
  | 'MISSING_FORECAST'
  | 'MISSING_MOVEMENT'
  | 'FEW_ACTIVE_DAYS'
  /** Tổng chặn lớn hơn SOH: tồn khả dụng lấy 0 (BR-04a). */
  | 'BLOCKED_EXCEEDS_SOH'
  /** Chưa nạp PO Pending của ngày chốt C: PO tính 0. */
  | 'MISSING_PO_PENDING'
  /** Có dòng PO tạo từ PoLateMonths tháng trở lên mà còn lại > 0 (BR-19c); tuổi dòng cũ nhất ở poLateAge. */
  | 'PO_LATE_RECEIPT'
  /** Tháng này dưới MinActiveDays ngày chạy máy và nhịp tháng trước lớn hơn: thực tế/ngày lấy nhịp tháng trước (BR-07, BR-06b). */
  | 'PREV_MONTH_USAGE'
  /** Nhu cầu tháng lấy số sửa tay thay dự báo (BR-05a). */
  | 'DEMAND_OVERRIDE'
  /** Version Forecast đang dùng có ngày lập sau ngày áp dụng của số sửa tay: nhắc xem lại (BR-05a). */
  | 'FORECAST_NEWER_THAN_OVERRIDE'
  /** Bản 3 thêm (bước 12): ba cờ do stockFlags.ts tính, gắn ở position-row.ts; calculatePosition không tự gắn (BR-49 → BR-51, không đổi mức). */
  | 'UNUSED_STOCK'
  | 'REORDER_NEEDED'
  | 'USAGE_DEVIATION';

/** Cờ chỉ để biết (dữ liệu do người dùng nhập có chủ đích), không phải vấn đề dữ liệu: bảng điều khiển không đếm (TASK-032). */
export const INFO_FLAGS: readonly DataWarning[] = ['DEMAND_OVERRIDE'];

/** Một dòng PO Pending của bản ngày chốt C (PO và PAG không phân biệt, BR-19b). */
export interface PurchaseOrderLine {
  /** Số PO (để trừ phần đã có kế hoạch giao trong dự phóng, BR-34). */
  poNumber: string;
  remainingKg: number;
  /**
   * Ngày tạo PO, YYYY-MM-DD (cột DeliveryDate của file: ERP để mặc định ngày giao = ngày tạo, PLAN-003 D8); null khi file
   * không ghi. Dùng cho tuổi PO (BR-19c) và thứ tự FIFO của đề xuất lịch giao (BR-36).
   */
  createdDate: string | null;
  /** NCC của dòng PO: đề xuất lịch giao ghi NCC theo PO (BR-36). Repository luôn điền; dữ liệu test vị thế có thể bỏ. */
  supplierId?: number;
  supplierCode?: string;
}

/** Nguồn cung của cặp tại C, đã tổng theo cặp (kg). */
export interface SupplyAtC {
  /** Tổng lệnh chặn hiệu lực tại C (BR-04). */
  blockedKg: number;
  /** TO đến nhà máy đang đi đường tại C (BR-20). */
  inTransitKg: number;
  /** Các dòng PO Pending của cặp, bản ngày C (BR-19). */
  purchaseOrders: PurchaseOrderLine[];
  /** false: chưa nạp PO Pending của ngày C. */
  poPendingLoaded: boolean;
  /** Phiếu nhận có ngày nhận sau C: chỉ hiển thị, không cộng (đã nằm trong PO pending của C; chủ dự án chốt 09/10/2026). */
  receivedAfterKg: number;
  /** Kế hoạch giao của cặp có PlanDate > C (FEATURE-07): chỉ dùng cho dự phóng tồn (BR-34), không vào DOI hay mức. */
  deliveryPlans: DeliveryPlanLine[];
}

/** Một dòng kế hoạch giao sau C; poNumber null = kế hoạch không PO. */
export interface DeliveryPlanLine {
  planDate: string;
  poNumber: string | null;
  /** NCC của dòng: kế hoạch không PO trừ vào PO cùng NCC (BR-36c). Repository luôn điền; null khi không rõ (không trừ). */
  supplierId: number | null;
  plannedKg: number;
}

/** Không có nguồn cung nào (dùng trong test, hoặc khi chưa có dữ liệu bản 2). */
export const NO_SUPPLY: SupplyAtC = {
  blockedKg: 0,
  inTransitKg: 0,
  purchaseOrders: [],
  poPendingLoaded: true,
  receivedAfterKg: 0,
  deliveryPlans: [],
};

export interface PositionInput {
  snapshotDate: string;
  /** Hôm nay theo APP_TIMEZONE (todayIn, DEC-19): mốc tính tuổi PO khi cấu hình PoAgeReference = TODAY (BR-19c). */
  today: string;
  /** SOH tại C; null = On Hand không có dòng của cặp → 0 (BR-15c). */
  sohKg: number | null;
  /** Dự báo tháng của C (BR-14); null = chưa có dự báo. */
  forecastMonthKg: number | null;
  /** Ngày lập của version dự báo đang dùng (BR-14); null khi chưa có dự báo. */
  forecastVersionDate: string | null;
  /** Nguồn của dự báo (BR-55): file mặc định hay file chốt đã chọn; bỏ trống / null khi chưa có dự báo. Chỉ chuyển sang kết quả để hiển thị. */
  forecastSource?: ForecastSource | null;
  /** Số sửa tay áp dụng tại C (BR-05b, chọn bằng pickDemandOverride); null = dùng dự báo. */
  demandOverride: { demandKg: number; effectiveDate: string } | null;
  usage: ActualUsage;
  config: SystemConfig;
  override: ThresholdOverride | null;
  supply: SupplyAtC;
}

export interface PositionResult {
  sohKg: number;
  blockedKg: number;
  availableKg: number;
  /** Dự báo của file (BR-14), kể cả khi đang dùng số sửa tay. */
  forecastMonthKg: number | null;
  forecastVersionDate: string | null;
  /** BR-55: nguồn của dự báo, SELECTED (file chốt đã chọn) hoặc DEFAULT (mặc định); null khi không có dự báo. */
  forecastSource: ForecastSource | null;
  /** Số sửa tay đang áp dụng tại C; null khi không có. */
  demandOverrideKg: number | null;
  /** Nhu cầu tháng dùng để tính BR-05: số sửa tay, không có thì dự báo; null khi cả hai không có. */
  demandMonthKg: number | null;
  stdDailyKg: number | null;
  mtdUsageKg: number | null;
  /** Tiêu hao cả tháng liền trước (MTD ngày chốt cuối tháng trước, BR-06b); null khi không có dòng Movement tháng trước. Chỉ hiển thị. */
  prevMonthUsageKg: number | null;
  /** BR-54: Tiêu hao MTD ÷ nhu cầu tháng đang dùng × 100, 1 chữ số lẻ (có thể > 100); null khi không có MTD hoặc nhu cầu tháng ≤ 0. Chỉ hiển thị. */
  usageProgressPct: number | null;
  /** BR-54: tổng kế hoạch giao (mọi dòng, kể cả không PO) có ngày trong (C, C+7], không cộng TO đi đường; 0 khi không có. Chỉ hiển thị. */
  delivery7dKg: number;
  activeDays: number;
  actualDailyKg: number;
  dailyKg: number;
  /** Tiêu hao/ngày chưa làm tròn: số đã chia ra DOI, dùng cho dự phóng tồn (TASK-031); giao diện hiện `dailyKg`. */
  dailyKgExact: number;
  /** Làm tròn 1 chữ số; null khi NO_DEMAND. Mức cảnh báo không xét trên số này mà trên DOI đã gom (cleanDoi, BR-09a). */
  doi: number | null;
  /** DOI thô, chưa làm tròn (null khi NO_DEMAND): đầu vào của gợi ý mua (BR-25); nơi so mốc tự gom bằng cleanDoi (BR-09a). Giao diện hiện `doi`. */
  doiExact: number | null;
  stockoutDate: string | null;
  level: AlertLevel;
  thresholds: Thresholds;
  inTransitKg: number;
  /** Tổng còn lại của PO Pending bản ngày C (PO và PAG gộp, BR-19b). */
  poPendingKg: number;
  receivedAfterKg: number;
  /** Số ngày được bảo vệ = (khả dụng + đi đường + PO) ÷ tiêu hao/ngày, 1 chữ số; null khi NO_DEMAND. Chỉ hiển thị (BR-16a). */
  coverDoi: number | null;
  /**
   * Hết hàng tính cả PO (AC-POS-01.75) = C + phần nguyên của số ngày được bảo vệ chưa làm tròn, cùng quy tắc với `stockoutDate`; null khi NO_DEMAND
   * hoặc quá 100 năm. Chỉ hiển thị (BR-16a): không xếp mức, không đổi cờ REORDER_NEEDED (BR-50).
   */
  coverStockoutDate: string | null;
  /** Tuổi của dòng PO trễ hạn nhận cũ nhất (BR-19c); null khi cặp không có dòng trễ. Đi cùng cờ PO_LATE_RECEIPT. */
  poLateAge: PoAge | null;
  dataWarnings: DataWarning[];
}

const MAX_STOCKOUT_DAYS = 36500;

/** Số ngày của cột "Lịch giao 7N" (BR-54). */
export const DELIVERY_WINDOW_DAYS = 7;

/** BR-54: Tiêu hao MTD ÷ nhu cầu tháng × 100, 1 chữ số lẻ. Nhu cầu tháng là số đang dùng (sửa tay hoặc dự báo, BR-05a). */
export function usageProgressPct(mtdUsageKg: number | null, demandMonthKg: number | null): number | null {
  if (mtdUsageKg === null || demandMonthKg === null || !(demandMonthKg > 0)) return null;
  return round((mtdUsageKg / demandMonthKg) * 100, 1);
}

/** BR-54: Σ kế hoạch giao có planDate trong (C, C+7]; kg làm tròn 6 chữ số để không dính sai số cộng dấu phẩy động. */
export function deliveryPlanned7d(snapshotDate: string, plans: readonly DeliveryPlanLine[]): number {
  const last = addDays(snapshotDate, DELIVERY_WINDOW_DAYS);
  return round(plans.filter((p) => p.planDate > snapshotDate && p.planDate <= last).reduce((t, p) => t + p.plannedKg, 0), 6);
}

/**
 * Làm tròn thường, 0,5 lên (Q-023). Phép chia dấu phẩy động có thể ra 3,7499999999999996 thay vì 3,75
 * (500 ÷ (400/3)): gom về 12 chữ số có nghĩa trước khi làm tròn để khớp cách Excel tính (TASK-003).
 */
export const round = (value: number, digits: number) => {
  const f = 10 ** digits;
  return Math.round(Number((value * f).toPrecision(12))) / f;
};

/**
 * BR-09a: số ngày gom về 12 chữ số có nghĩa trước khi so ngưỡng (BR-10, BR-25) hoặc lấy phần nguyên:
 * 1250 ÷ (5000/28) = 6,999999999999999 → 7. Không phải làm tròn hiển thị: 6,99 vẫn là 6,99.
 */
export const cleanDoi = (value: number) => Number(value.toPrecision(12));

/** Phần nguyên sau khi gom theo BR-09a (TASK-031, khớp dự phóng). */
const wholeDays = (value: number) => Math.floor(cleanDoi(value));

/**
 * Ngày cạn của một số ngày tồn tính từ ngày chốt C: C + phần nguyên của số ngày chưa làm tròn; null khi không có số ngày (NO_DEMAND) hoặc quá
 * 100 năm. Một quy tắc cho cả "Ngày hết hàng" (từ DOI) và "Hết hàng tính cả PO" (từ số ngày được bảo vệ, AC-POS-01.75), ở dòng và hàng tổng.
 */
export function daysToDate(snapshotDate: string, days: number | null): string | null {
  return days === null || days > MAX_STOCKOUT_DAYS ? null : addDays(snapshotDate, wholeDays(days));
}

export interface StockDays {
  /** Số ngày chưa làm tròn; null khi NO_DEMAND. */
  doiExact: number | null;
  /** Làm tròn 1 chữ số (chỉ để hiển thị); null khi NO_DEMAND. */
  doi: number | null;
  stockoutDate: string | null;
  level: AlertLevel;
}

/**
 * Từ một lượng kg: số ngày (BR-09), ngày hết hàng và mức (BR-10, BR-09a, BR-11) theo tiêu hao/ngày chưa làm tròn và ngưỡng hiệu lực của cặp.
 * Một quy tắc cho tồn khả dụng ở bảng vị thế và cho "sau xuất" (BR-82), xem trước khi chuyển (BR-83).
 */
export function stockDays(snapshotDate: string, kg: number, dailyKg: number, thresholds: Thresholds): StockDays {
  if (dailyKg === 0) return { doiExact: null, doi: null, stockoutDate: null, level: 'NO_DEMAND' }; // BR-11
  const doi = kg / dailyKg; // BR-09
  const levelDoi = cleanDoi(doi); // BR-09a
  let level: AlertLevel;
  if (kg === 0 || levelDoi < thresholds.criticalDays) level = 'CRITICAL';
  else if (levelDoi < thresholds.warningDays) level = 'WARNING';
  else if (levelDoi > thresholds.overstockDays) level = 'OVERSTOCK';
  else level = 'BALANCED';
  // Ngày hết hàng = C + phần nguyên của DOI (tạm); DOI quá 100 năm thì không ghi ngày.
  return { doiExact: doi, doi: round(doi, 1), stockoutDate: daysToDate(snapshotDate, doi), level };
}

export function calculatePosition(input: PositionInput): PositionResult {
  const { config, usage, supply } = input;
  const warnings: DataWarning[] = [];

  if (input.sohKg === null) warnings.push('MISSING_SOH');
  const sohKg = input.sohKg ?? 0;
  // BR-03, BR-04a: khả dụng = SOH − chặn, không âm
  if (supply.blockedKg > sohKg) warnings.push('BLOCKED_EXCEEDS_SOH');
  const availableKg = Math.max(0, sohKg - supply.blockedKg);
  if (!supply.poPendingLoaded) warnings.push('MISSING_PO_PENDING');
  const poPendingKg = supply.purchaseOrders.reduce((t, l) => t + l.remainingKg, 0);
  const poLateAge = oldestLateAge(supply.purchaseOrders, poAgeRefDate(config, input.snapshotDate, input.today), config.poLateMonths);
  if (poLateAge) warnings.push('PO_LATE_RECEIPT');

  // BR-05 với nhu cầu tháng = số sửa tay (BR-05a), không có thì dự báo; cả hai không có thì chỉ dùng tiêu hao thực tế.
  const forecastVersionDate = input.forecastVersionDate;
  const override = input.demandOverride;
  const demandMonthKg = override ? override.demandKg : input.forecastMonthKg;
  if (override) {
    warnings.push('DEMAND_OVERRIDE');
    if (isForecastNewer(override.effectiveDate, forecastVersionDate)) warnings.push('FORECAST_NEWER_THAN_OVERRIDE');
  } else if (input.forecastMonthKg === null) {
    warnings.push('MISSING_FORECAST');
  }
  const stdDailyKg = demandMonthKg === null ? null : demandMonthKg / config.standardMonthDays;

  // BR-06: MTD ÷ số ngày chạy máy của cặp (Q-006).
  if (usage.mtdUsageKg === null) warnings.push('MISSING_MOVEMENT');
  if (usage.mtdUsageKg !== null && usage.activeDays > 0 && usage.activeDays < config.minActiveDays) {
    warnings.push('FEW_ACTIVE_DAYS');
  }
  let actualDailyKg = usage.mtdUsageKg !== null && usage.activeDays > 0 ? usage.mtdUsageKg / usage.activeDays : 0;
  // BR-07 (Q-025): tháng này dưới MinActiveDays ngày chạy máy (kể cả 0 ngày, không có Movement) → thực tế/ngày =
  // max(nhịp tháng này, nhịp tháng trước = MTD cuối tháng trước ÷ số ngày chạy máy tháng trước). BR-06b là trường hợp
  // riêng (không dự báo, tháng này 0). Tháng trước không dùng thì giữ nhịp tháng này (có thể 0 → NO_DEMAND).
  const prev = usage.previousMonth;
  const prevDailyKg = prev && prev.activeDays > 0 && prev.usageKg > 0 ? prev.usageKg / prev.activeDays : 0;
  if (usage.activeDays < config.minActiveDays && prevDailyKg > actualDailyKg) {
    actualDailyKg = prevDailyKg;
    warnings.push('PREV_MONTH_USAGE');
  }

  const dailyKg = Math.max(stdDailyKg ?? 0, actualDailyKg); // BR-08

  // Cơ sở xét "dùng ít" (Q-011, tạm): nhu cầu tháng (sửa tay hoặc dự báo), không có thì tiêu hao thực tế quy ra tháng.
  const monthlyUsageKg = demandMonthKg ?? actualDailyKg * config.standardMonthDays;
  const thresholds = resolveThresholds(config, input.override, monthlyUsageKg);

  const stock = stockDays(input.snapshotDate, availableKg, dailyKg, thresholds);
  const coverDoi = dailyKg === 0 ? null : (availableKg + supply.inTransitKg + poPendingKg) / dailyKg; // BR-16a

  return {
    sohKg,
    blockedKg: supply.blockedKg,
    availableKg,
    forecastMonthKg: input.forecastMonthKg,
    forecastVersionDate,
    forecastSource: input.forecastSource ?? null,
    demandOverrideKg: override ? override.demandKg : null,
    demandMonthKg,
    stdDailyKg: stdDailyKg === null ? null : round(stdDailyKg, 2),
    mtdUsageKg: usage.mtdUsageKg,
    prevMonthUsageKg: prev ? prev.usageKg : null,
    usageProgressPct: usageProgressPct(usage.mtdUsageKg, demandMonthKg),
    delivery7dKg: deliveryPlanned7d(input.snapshotDate, supply.deliveryPlans),
    activeDays: usage.activeDays,
    actualDailyKg: round(actualDailyKg, 2),
    dailyKg: round(dailyKg, 2),
    dailyKgExact: dailyKg,
    doi: stock.doi,
    doiExact: stock.doiExact,
    stockoutDate: stock.stockoutDate,
    level: stock.level,
    thresholds,
    inTransitKg: supply.inTransitKg,
    poPendingKg,
    receivedAfterKg: supply.receivedAfterKg,
    coverDoi: coverDoi === null ? null : round(coverDoi, 1),
    coverStockoutDate: daysToDate(input.snapshotDate, coverDoi),
    poLateAge,
    dataWarnings: warnings,
  };
}
