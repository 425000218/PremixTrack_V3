// Quy tắc tồn bị khóa (FEATURE-06, TASK-027): kiểm dữ liệu khóa, mở khóa (BR-28), trạng thái suy ra từ EndDate.
// Lệnh hiệu lực tại ngày chốt C theo BR-04 — tính ở truy vấn vị thế (MssqlPositionDataRepository), không lặp ở đây.
// Hàm thuần: ngày là tham số 'YYYY-MM-DD', không đọc thời gian hệ thống.
import type { ErrorDetail } from '../../../common/errors.js';
import { parseIsoDate } from '../../import/domain/dates.js';

export const REASON_MAX_LENGTH = 250;
/** Trần số kg (DECIMAL(18,0) chứa được nhiều hơn; chặn số gõ nhầm quá lớn). */
export const MAX_BLOCK_KG = 999_999_999;

/** Không có cột trạng thái (BR-28): chưa có EndDate → đang khóa; có EndDate → đã mở khóa (hết hiệu lực từ EndDate). */
export type BlockStatus = 'ACTIVE' | 'RELEASED';
export const blockStatus = (endDate: string | null): BlockStatus => (endDate === null ? 'ACTIVE' : 'RELEASED');

export interface NewBlock {
  factoryId: number;
  materialId: number;
  blockedKg: number;
  reason: string | null;
  startDate: string;
}

const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** Body của POST /blocks → lệnh khóa đã chuẩn hóa, hoặc danh sách lỗi theo trường. */
export function parseNewBlock(body: Record<string, unknown>): { block: NewBlock } | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  const allowed = ['factoryId', 'materialId', 'blockedKg', 'reason', 'startDate'];
  for (const k of Object.keys(body)) if (!allowed.includes(k)) errors.push({ field: k, message: 'Không có trường này' });

  if (!positiveId(body.factoryId)) errors.push({ field: 'factoryId', message: 'Bắt buộc, số nguyên dương' });
  if (!positiveId(body.materialId)) errors.push({ field: 'materialId', message: 'Bắt buộc, số nguyên dương' });

  const kg = body.blockedKg;
  if (typeof kg !== 'number' || !Number.isInteger(kg) || kg <= 0 || kg > MAX_BLOCK_KG) {
    errors.push({ field: 'blockedKg', message: 'Số kg nguyên lớn hơn 0 (BR-28)' });
  }

  let reason: string | null = null;
  if (body.reason !== undefined && body.reason !== null) {
    if (typeof body.reason !== 'string' || body.reason.trim().length > REASON_MAX_LENGTH) {
      errors.push({ field: 'reason', message: `Chuỗi tối đa ${REASON_MAX_LENGTH} ký tự` });
    } else {
      reason = body.reason.trim() || null;
    }
  }

  const startDate = typeof body.startDate === 'string' ? parseIsoDate(body.startDate) : null;
  if (!startDate) errors.push({ field: 'startDate', message: 'Bắt buộc, dạng YYYY-MM-DD' });

  if (errors.length > 0) return { errors };
  return {
    block: { factoryId: body.factoryId as number, materialId: body.materialId as number, blockedKg: kg as number, reason, startDate: startDate! },
  };
}

/** Body của POST /blocks/:id/release → ngày kết thúc, hoặc lỗi (thiếu ngày → 400, AC-06.04). */
export function parseReleaseBody(body: Record<string, unknown>): { endDate: string } | { errors: ErrorDetail[] } {
  const extra = Object.keys(body).filter((k) => k !== 'endDate');
  const errors: ErrorDetail[] = extra.map((k) => ({ field: k, message: 'Không có trường này' }));
  const endDate = typeof body.endDate === 'string' ? parseIsoDate(body.endDate) : null;
  if (!endDate) errors.push({ field: 'endDate', message: 'Bắt buộc, dạng YYYY-MM-DD' });
  return errors.length > 0 || !endDate ? { errors } : { endDate };
}

/** Tồn của cặp để xét giới hạn khóa (BR-28a): SOH ở ngày chốt mới nhất và tổng các lệnh còn đang khóa. */
export interface BlockStock {
  /** Ngày chốt mới nhất có số tồn; null = chưa nạp On Hand lần nào. */
  snapshotDate: string | null;
  sohKg: number;
  activeBlockedKg: number;
}

/**
 * BR-28a: tổng lệnh đang khóa + lệnh mới không được vượt SOH hiện tại của cặp.
 * Trả `null` khi khóa được; vượt thì trả số kg tối đa còn khóa được (không âm).
 */
export function exceedsStock(stock: BlockStock, newKg: number): { maxKg: number } | null {
  const maxKg = Math.max(0, stock.sohKg - stock.activeBlockedKg);
  return newKg > maxKg ? { maxKg } : null;
}

/** Lý do không mở khóa được một lệnh đang có. */
export type ReleaseProblem = 'ALREADY_RELEASED' | 'END_BEFORE_START';

/**
 * Lệnh `block` có mở khóa được với ngày kết thúc `endDate` không (BR-28, FEATURE-06 mục Lỗi).
 * Trả `null` khi được; ngày dạng 'YYYY-MM-DD' nên so sánh chuỗi là đúng thứ tự ngày.
 */
export function checkRelease(block: { startDate: string; endDate: string | null }, endDate: string): ReleaseProblem | null {
  // Đã mở khóa thì báo trước (chủ dự án chọn 10/10/2026): người dùng biết không cần làm gì nữa, khỏi sửa ngày vô ích.
  if (block.endDate !== null) return 'ALREADY_RELEASED';
  if (endDate < block.startDate) return 'END_BEFORE_START';
  return null;
}
