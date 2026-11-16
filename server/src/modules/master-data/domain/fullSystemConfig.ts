// Màn hình Cấu hình chung (F02b, US-ADM-05): đủ 18 tham số của cfg_System. `systemConfigRules.ts` và `thresholds.ts` (chép từ FE,
// G4) chỉ biết 12 tham số tính vị thế; 6 tham số bản 3 thêm (Phụ lục A.11: BR-49 → BR-51, BR-48, BR-44, BR-64) kiểm ở đây, không sửa file chép.
// Hàm thuần.
import type { ErrorDetail } from '../../../common/errors.js';
import { checkSystemConfig, SYSTEM_CONFIG_FIELDS } from './systemConfigRules.js';
import type { SystemConfig } from './thresholds.js';

/** 6 tham số bản 3 thêm vào cfg_System; giá trị mặc định BR-49 → BR-51 đã chốt 60 ngày, 20 ngày, 30 %. */
export interface ExtraSystemConfig {
  /** BR-49: tồn không phát sinh từ N ngày (SMALLINT). */
  unusedStockDays: number;
  /** BR-50: số ngày bao phủ để gợi ý đặt lại. */
  reorderCoverDays: number;
  /** BR-51: lệch tiêu hao thực tế so với nhu cầu tháng, theo %. */
  usageDeviationPct: number;
  /** BR-48: dữ liệu cũ khi hôm nay − ngày chốt mới nhất lớn hơn số ngày này. */
  staleDataDays: number;
  /** BR-44: TO đi đường từ N ngày thì gắn cờ. */
  transitAlertDays: number;
  /** BR-64: số ngày vận chuyển điều chuyển chung, cộng vào ngày cần hàng mặc định của đề nghị điều chuyển (0 → 30). */
  transferLeadDays: number;
}

export type FullSystemConfig = SystemConfig & ExtraSystemConfig;

export const EXTRA_CONFIG_FIELDS: readonly (keyof ExtraSystemConfig)[] = [
  'unusedStockDays',
  'reorderCoverDays',
  'usageDeviationPct',
  'staleDataDays',
  'transitAlertDays',
  'transferLeadDays',
];

/** Tham số PUT /config/system được bỏ trống (giữ giá trị hiện tại): client cũ chưa biết `transferLeadDays` vẫn lưu được (SP: NULL = giữ nguyên). */
export const OPTIONAL_CONFIG_FIELDS: readonly (keyof FullSystemConfig)[] = ['transferLeadDays'];

/** Cấu hình gửi lên để sửa: như FullSystemConfig nhưng `transferLeadDays` có thể vắng. */
export type SystemConfigUpdate = Omit<FullSystemConfig, 'transferLeadDays'> & { transferLeadDays?: number };

/** Mọi tham số của PUT /config/system, theo thứ tự cột của cfg_System. */
export const FULL_CONFIG_FIELDS: readonly (keyof FullSystemConfig)[] = [...SYSTEM_CONFIG_FIELDS, ...EXTRA_CONFIG_FIELDS];

/** Mặc định đã chốt của 5 tham số thêm (khớp DEFAULT trong schema A.11 và seed). */
export const EXTRA_CONFIG_DEFAULTS: Readonly<ExtraSystemConfig> = {
  unusedStockDays: 60,
  reorderCoverDays: 20,
  usageDeviationPct: 30,
  staleDataDays: 2,
  transitAlertDays: 7,
  transferLeadDays: 2,
};

const MAX_SMALLINT = 32767;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown): v is number => isNum(v) && Number.isInteger(v);
const oneDecimal = (v: number) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9;

/** Kiểm 6 tham số thêm theo CHECK của schema (CK_cfg_UnusedStock … CK_cfg_TransitAlert, CK_cfg_TransferLead) và kiểu cột. Rỗng = hợp lệ. */
export function checkExtraConfig(input: Record<string, unknown>): ErrorDetail[] {
  const v = input;
  const details: ErrorDetail[] = [];
  if (!isInt(v.unusedStockDays) || v.unusedStockDays < 1 || v.unusedStockDays > MAX_SMALLINT) {
    details.push({ field: 'unusedStockDays', message: 'Số nguyên ngày 1–32767 (BR-49)' });
  }
  // DECIMAL(6,1)
  if (!isNum(v.reorderCoverDays) || v.reorderCoverDays <= 0 || v.reorderCoverDays > 99999.9 || !oneDecimal(v.reorderCoverDays)) {
    details.push({ field: 'reorderCoverDays', message: 'Số ngày > 0, tối đa 1 chữ số lẻ (BR-50)' });
  }
  // DECIMAL(5,1)
  if (!isNum(v.usageDeviationPct) || v.usageDeviationPct <= 0 || v.usageDeviationPct > 9999.9 || !oneDecimal(v.usageDeviationPct)) {
    details.push({ field: 'usageDeviationPct', message: 'Phần trăm > 0, tối đa 1 chữ số lẻ (BR-51)' });
  }
  if (!isInt(v.staleDataDays) || v.staleDataDays < 1 || v.staleDataDays > MAX_SMALLINT) {
    details.push({ field: 'staleDataDays', message: 'Số nguyên ngày 1–32767 (BR-48)' });
  }
  if (!isInt(v.transitAlertDays) || v.transitAlertDays < 1 || v.transitAlertDays > 365) {
    details.push({ field: 'transitAlertDays', message: 'Số nguyên ngày 1–365 (BR-44)' });
  }
  // Vắng = giữ giá trị hiện tại; có thì phải là số nguyên 0–30 (CK_cfg_TransferLead, TINYINT).
  if (v.transferLeadDays !== undefined && (!isInt(v.transferLeadDays) || v.transferLeadDays < 0 || v.transferLeadDays > 30)) {
    details.push({ field: 'transferLeadDays', message: 'Số nguyên ngày 0–30 (BR-64)' });
  }
  return details;
}

/** Kiểm cả 18 tham số (transferLeadDays được bỏ trống): 12 tham số cũ (BR-12 …) rồi 6 tham số thêm. Rỗng = hợp lệ. */
export function checkFullSystemConfig(input: Record<string, unknown>): ErrorDetail[] {
  return [...checkSystemConfig(input), ...checkExtraConfig(input)];
}
