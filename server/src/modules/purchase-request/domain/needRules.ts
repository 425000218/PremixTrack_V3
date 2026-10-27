// Quy tắc danh sách cần mua (F08b, US-SUP-10; đặc tả 5.9; Q-027, Q-028): kiểm body, đổi tay trạng thái, làm tròn lượng thiếu.
// Hàm thuần, không import NestJS, TypeORM, mssql; lượng thiếu do position/domain/suggestDeliveries tính (G3, một nơi tính), ở đây chỉ làm tròn kg.
import type { ErrorDetail } from '../../../common/errors.js';
import { round } from '../../position/domain/calculatePosition.js';

export const NEED_STATUSES = ['WAITING', 'CONVERTED', 'DROPPED'] as const;
export type NeedStatus = (typeof NEED_STATUSES)[number];
/** Trạng thái đích được đổi tay từ WAITING: ĐÃ CHUYỂN (CONVERTED) hoặc BỎ (DROPPED). Hệ thống không tự tạo đề nghị mua (đặc tả 5.9). */
export const NEED_TARGET_STATUSES = ['CONVERTED', 'DROPPED'] as const;
export type NeedTargetStatus = (typeof NEED_TARGET_STATUSES)[number];

/** Nhãn tiếng Việt của trạng thái (đặc tả 5.9: CHỜ / ĐÃ CHUYỂN / BỎ). */
export const NEED_STATUS_LABELS: Readonly<Record<NeedStatus, string>> = { WAITING: 'Chờ', CONVERTED: 'Đã chuyển', DROPPED: 'Bỏ' };

/** Trần số kg một dòng (chặn số bất thường; DECIMAL(18,0) chứa được nhiều hơn), cùng cỡ MAX_REQUEST_KG của đề nghị mua. */
export const MAX_NEED_KG = 999_999_999;

/**
 * Lượng thiếu (kg, có thể lẻ) → kg nguyên LÀM TRÒN LÊN, vì cột ShortageKg là DECIMAL(18,0) và danh sách cần mua không được thấp hơn số thiếu thật.
 * Gom 6 chữ số trước khi làm tròn (như suggestDeliveries) để sai số dấu phẩy động không đẩy 100,0000000001 thành 101. null khi không thiếu (≤ 0).
 */
export function shortageKgToWhole(kg: number): number | null {
  const g = round(kg, 6);
  if (!(g > 0)) return null;
  return Math.min(Math.ceil(g), MAX_NEED_KG);
}

const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

export interface AddNeedBody {
  factoryId: number;
  materialId: number;
}

/** Body của POST /purchase-needs: CHỈ cặp (Q-027 a; không nhận lượng từ client) → cặp đã chuẩn hóa, hoặc lỗi theo trường. */
export function parseAddBody(body: Record<string, unknown>): AddNeedBody | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (k !== 'factoryId' && k !== 'materialId') errors.push({ field: k, message: 'Không có trường này (lượng thiếu do hệ thống tính)' });
  if (!positiveId(body.factoryId)) errors.push({ field: 'factoryId', message: 'Bắt buộc, số nguyên dương' });
  if (!positiveId(body.materialId)) errors.push({ field: 'materialId', message: 'Bắt buộc, số nguyên dương' });
  if (errors.length > 0) return { errors };
  return { factoryId: body.factoryId as number, materialId: body.materialId as number };
}

/** Body của PUT /purchase-needs/:id/status → trạng thái đích, hoặc lỗi (AC-SUP-10.3). */
export function parseNeedStatusBody(body: Record<string, unknown>): { status: NeedTargetStatus } | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (k !== 'status') errors.push({ field: k, message: 'Không có trường này' });
  const status = body.status;
  if (typeof status !== 'string' || !(NEED_TARGET_STATUSES as readonly string[]).includes(status)) {
    errors.push({ field: 'status', message: `Một trong ${NEED_TARGET_STATUSES.join(', ')}` });
  }
  if (errors.length > 0) return { errors };
  return { status: status as NeedTargetStatus };
}

/** Chỉ dòng WAITING đổi được trạng thái; CONVERTED, DROPPED là trạng thái cuối (cặp ấy được thêm dòng WAITING mới sau đó). */
export const canChangeNeedStatus = (current: NeedStatus) => current === 'WAITING';
