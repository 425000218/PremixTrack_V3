// Quy tắc đề nghị điều chuyển (F09, US-SUP-13; BR-63, BR-64): kiểm dòng tạo, mã TRyyMMdd-nnn, đổi trạng thái tay, ngày cần mặc định.
// Hàm thuần: "hôm nay" là tham số 'YYYY-MM-DD' (AppClock ở tầng ngoài, G9). Lượng dư kiểm ở transferSuggestion.ts, không lặp ở đây.
import type { ErrorDetail } from '../../../common/errors.js';
import { addDays, parseIsoDate } from '../../import/domain/dates.js';

export const TRANSFER_REQUEST_STATUSES = ['SENT', 'MATCHED', 'EXPIRED', 'CANCELLED'] as const;
export type TransferRequestStatus = (typeof TRANSFER_REQUEST_STATUSES)[number];
/** Trạng thái đích được đổi tay từ SENT (BR-63). */
export const TARGET_STATUSES = ['MATCHED', 'EXPIRED', 'CANCELLED'] as const;
export type TargetStatus = (typeof TARGET_STATUSES)[number];

export const TRANSFER_NUMBER_MAX_LENGTH = 30;
/** Số đề nghị tối đa một lần xuất. */
export const MAX_EXPORT_IDS = 200;
/** Trần số kg một đề nghị (chặn số gõ nhầm quá lớn; DECIMAL(18,0) chứa được nhiều hơn). */
export const MAX_REQUEST_KG = 999_999_999;

/** Mã đề nghị: `TR` + yyMMdd của ngày tạo + `-` + số thứ tự trong ngày (tối thiểu 3 chữ số), vd `TR261116-001` (BR-63). */
export const codePrefix = (requestDate: string) => `TR${requestDate.slice(2, 4)}${requestDate.slice(5, 7)}${requestDate.slice(8, 10)}-`;

export function generateRequestCode(requestDate: string, seq: number): string {
  return `${codePrefix(requestDate)}${String(seq).padStart(3, '0')}`;
}

/** Số thứ tự kế tiếp trong ngày từ mã lớn nhất đã có của ngày đó (null → 1). */
export function nextSequence(maxCode: string | null): number {
  if (maxCode === null) return 1;
  const n = Number(maxCode.slice(maxCode.lastIndexOf('-') + 1));
  return Number.isInteger(n) && n >= 0 ? n + 1 : 1;
}

/** BR-64: ngày cần hàng mặc định = hôm nay + TransferLeadDays (cfg_System, 0 → 30). */
export function defaultNeedByDate(today: string, transferLeadDays: number): string {
  return addDays(today, transferLeadDays);
}

export interface NewTransferRequest {
  fromFactoryId: number;
  toFactoryId: number;
  materialId: number;
  requestedQtyKg: number;
  needByDate: string;
}

const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

/**
 * Body của POST /transfer-requests → đề nghị đã chuẩn hóa, hoặc lỗi theo trường (AC-SUP-13.4).
 * Ngày cần bỏ trống → mặc định `defaultNeedBy` (BR-64); có thì không trước hôm nay (ngày tạo). Hai nhà máy phải khác nhau.
 */
export function parseCreateBody(body: Record<string, unknown>, today: string, defaultNeedBy: string): NewTransferRequest | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) {
    if (!['fromFactoryId', 'toFactoryId', 'materialId', 'requestedQtyKg', 'needByDate'].includes(k)) errors.push({ field: k, message: 'Không có trường này' });
  }
  for (const f of ['fromFactoryId', 'toFactoryId', 'materialId']) if (!positiveId(body[f])) errors.push({ field: f, message: 'Bắt buộc, số nguyên dương' });
  if (positiveId(body.fromFactoryId) && body.fromFactoryId === body.toFactoryId) {
    errors.push({ field: 'toFactoryId', message: 'Nhà máy cho phải khác nhà máy nhận (BR-63)' });
  }

  const kg = body.requestedQtyKg;
  if (typeof kg !== 'number' || !Number.isInteger(kg) || kg <= 0 || kg > MAX_REQUEST_KG) {
    errors.push({ field: 'requestedQtyKg', message: 'Số kg nguyên lớn hơn 0 (BR-01a, BR-63)' });
  }

  let needByDate = defaultNeedBy;
  if (body.needByDate !== undefined && body.needByDate !== null && body.needByDate !== '') {
    const d = typeof body.needByDate === 'string' ? parseIsoDate(body.needByDate) : null;
    if (!d) errors.push({ field: 'needByDate', message: 'Dạng YYYY-MM-DD' });
    else if (d < today) errors.push({ field: 'needByDate', message: 'Không được trước ngày tạo (hôm nay) (BR-64)' });
    else needByDate = d;
  }

  if (errors.length > 0) return { errors };
  return {
    fromFactoryId: body.fromFactoryId as number,
    toFactoryId: body.toFactoryId as number,
    materialId: body.materialId as number,
    requestedQtyKg: kg as number,
    needByDate,
  };
}

/** BR-60, BR-63: số kg không vượt dư của nhà máy cho. Trả lỗi kèm số kg tối đa, hoặc null khi hợp lệ. */
export function checkAgainstSurplus(requestedQtyKg: number, surplusKg: number): ErrorDetail | null {
  if (requestedQtyKg <= surplusKg) return null;
  return { field: 'requestedQtyKg', message: `Vượt lượng dư của nhà máy cho (BR-60); tối đa ${surplusKg} kg` };
}

export interface StatusChange {
  status: TargetStatus;
  /** Chỉ có với MATCHED. */
  transferNumber: string | null;
}

/** Body của PUT /transfer-requests/:id/status → trạng thái đích, hoặc lỗi (AC-SUP-13.8): MATCHED bắt buộc số TO; trạng thái khác không có số TO. */
export function parseStatusBody(body: Record<string, unknown>): StatusChange | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (k !== 'status' && k !== 'transferNumber') errors.push({ field: k, message: 'Không có trường này' });

  const status = body.status;
  if (typeof status !== 'string' || !(TARGET_STATUSES as readonly string[]).includes(status)) {
    errors.push({ field: 'status', message: `Một trong ${TARGET_STATUSES.join(', ')} (BR-63)` });
  }

  const raw = body.transferNumber;
  const transferNumber = typeof raw === 'string' ? raw.trim() : null;
  if (raw !== undefined && raw !== null && typeof raw !== 'string') {
    errors.push({ field: 'transferNumber', message: 'Chuỗi' });
  } else if (status === 'MATCHED') {
    if (!transferNumber) errors.push({ field: 'transferNumber', message: 'Bắt buộc số TO khi chuyển sang MATCHED (BR-63)' });
    else if (transferNumber.length > TRANSFER_NUMBER_MAX_LENGTH) errors.push({ field: 'transferNumber', message: `Tối đa ${TRANSFER_NUMBER_MAX_LENGTH} ký tự` });
  } else if (transferNumber) {
    errors.push({ field: 'transferNumber', message: 'Chỉ dùng khi chuyển sang MATCHED' });
  }

  if (errors.length > 0) return { errors };
  return { status: status as TargetStatus, transferNumber: status === 'MATCHED' ? transferNumber : null };
}

/** BR-63: chỉ đề nghị SENT đổi được trạng thái; MATCHED, EXPIRED, CANCELLED là trạng thái cuối (không tự hết hạn). */
export const canChangeStatus = (current: TransferRequestStatus) => current === 'SENT';
