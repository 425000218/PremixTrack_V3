// Quy tắc đề nghị mua (FEATURE-08, TASK-029): kiểm dòng tạo, sinh mã, đổi trạng thái tay (BR-27, BR-27a), điền sẵn ngày cần.
// Lượng gợi ý tính ở position/domain/suggestPurchaseQty (DEC-04), không lặp ở đây.
// Hàm thuần: "hôm nay" là tham số 'YYYY-MM-DD' (todayIn ở tầng ngoài, DEC-19).
import type { ErrorDetail } from '../../../common/errors.js';
import { parseIsoDate } from '../../import/domain/dates.js';

export const REQUEST_STATUSES = ['SENT', 'MATCHED', 'EXPIRED', 'CANCELLED'] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];
/** Trạng thái đích được đổi tay từ SENT (BR-27a). */
export const TARGET_STATUSES = ['MATCHED', 'EXPIRED', 'CANCELLED'] as const;
export type TargetStatus = (typeof TARGET_STATUSES)[number];

export const PO_NUMBER_MAX_LENGTH = 30;
/** Số dòng tối đa một lần tạo. */
export const MAX_CREATE_LINES = 200;
/** Trần số kg một đề nghị (chặn số gõ nhầm quá lớn; DECIMAL(18,0) chứa được nhiều hơn). */
export const MAX_REQUEST_KG = 999_999_999;

/** Mã đề nghị: `PR` + yyMMdd của ngày tạo + `-` + số thứ tự trong ngày (tối thiểu 3 chữ số), vd `PR261010-001`. */
export const codePrefix = (requestDate: string) => `PR${requestDate.slice(2, 4)}${requestDate.slice(5, 7)}${requestDate.slice(8, 10)}-`;

export function generateRequestCode(requestDate: string, seq: number): string {
  return `${codePrefix(requestDate)}${String(seq).padStart(3, '0')}`;
}

/** Số thứ tự kế tiếp trong ngày từ mã lớn nhất đã có của ngày đó (null → 1). */
export function nextSequence(maxCode: string | null): number {
  if (maxCode === null) return 1;
  const n = Number(maxCode.slice(maxCode.lastIndexOf('-') + 1));
  return Number.isInteger(n) && n >= 0 ? n + 1 : 1;
}

/** Ngày cần điền sẵn: ngày dự kiến hết hàng, sớm hơn hôm nay (hoặc không có) thì lấy hôm nay. */
export function prefillNeedBy(stockoutDate: string | null, today: string): string {
  return stockoutDate !== null && stockoutDate > today ? stockoutDate : today;
}

export interface NewRequestLine {
  factoryId: number;
  materialId: number;
  requestedQtyKg: number;
  supplierId: number | null;
  needByDate: string | null;
}

const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** Body của POST /purchase-requests → các dòng đã chuẩn hóa, hoặc lỗi theo trường (AC-T29.03). */
export function parseCreateBody(body: Record<string, unknown>, today: string): { lines: NewRequestLine[] } | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (k !== 'lines') errors.push({ field: k, message: 'Không có trường này' });
  if (!Array.isArray(body.lines) || body.lines.length === 0 || body.lines.length > MAX_CREATE_LINES) {
    errors.push({ field: 'lines', message: `Bắt buộc, mảng 1 → ${MAX_CREATE_LINES} dòng` });
    return { errors };
  }

  const lines: NewRequestLine[] = [];
  const seen = new Map<string, number>();
  body.lines.forEach((raw, i) => {
    const at = (f: string) => `lines[${i}].${f}`;
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      errors.push({ field: `lines[${i}]`, message: 'Phải là object' });
      return;
    }
    const l = raw as Record<string, unknown>;
    const before = errors.length;
    for (const k of Object.keys(l)) {
      if (!['factoryId', 'materialId', 'requestedQtyKg', 'supplierId', 'needByDate'].includes(k)) errors.push({ field: at(k), message: 'Không có trường này' });
    }
    for (const f of ['factoryId', 'materialId']) if (!positiveId(l[f])) errors.push({ field: at(f), message: 'Bắt buộc, số nguyên dương' });

    const kg = l.requestedQtyKg;
    if (typeof kg !== 'number' || !Number.isInteger(kg) || kg <= 0 || kg > MAX_REQUEST_KG) {
      errors.push({ field: at('requestedQtyKg'), message: 'Số kg nguyên lớn hơn 0 (BR-01a)' });
    }

    let supplierId: number | null = null;
    if (l.supplierId !== undefined && l.supplierId !== null) {
      if (positiveId(l.supplierId)) supplierId = l.supplierId as number;
      else errors.push({ field: at('supplierId'), message: 'Số nguyên dương' });
    }

    let needByDate: string | null = null;
    if (l.needByDate !== undefined && l.needByDate !== null && l.needByDate !== '') {
      const d = typeof l.needByDate === 'string' ? parseIsoDate(l.needByDate) : null;
      if (!d) errors.push({ field: at('needByDate'), message: 'Dạng YYYY-MM-DD' });
      else if (d < today) errors.push({ field: at('needByDate'), message: 'Không được trước hôm nay' });
      else needByDate = d;
    }

    if (positiveId(l.factoryId) && positiveId(l.materialId)) {
      const key = `${l.factoryId}|${l.materialId}`;
      const first = seen.get(key);
      if (first !== undefined) errors.push({ field: at('materialId'), message: `Cặp nhà máy – nguyên liệu trùng với dòng ${first + 1}` });
      else seen.set(key, i);
    }

    if (errors.length === before) {
      lines.push({ factoryId: l.factoryId as number, materialId: l.materialId as number, requestedQtyKg: kg as number, supplierId, needByDate });
    }
  });
  return errors.length > 0 ? { errors } : { lines };
}

export interface StatusChange {
  status: TargetStatus;
  /** Chỉ có với MATCHED. */
  poNumber: string | null;
}

/** Body của PUT /purchase-requests/:id/status → trạng thái đích, hoặc lỗi (AC-08.05, AC-T29.04). */
export function parseStatusBody(body: Record<string, unknown>): StatusChange | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (k !== 'status' && k !== 'poNumber') errors.push({ field: k, message: 'Không có trường này' });

  const status = body.status;
  if (typeof status !== 'string' || !(TARGET_STATUSES as readonly string[]).includes(status)) {
    errors.push({ field: 'status', message: `Một trong ${TARGET_STATUSES.join(', ')} (BR-27a)` });
  }

  const rawPo = body.poNumber;
  const poNumber = typeof rawPo === 'string' ? rawPo.trim() : null;
  if (rawPo !== undefined && rawPo !== null && typeof rawPo !== 'string') {
    errors.push({ field: 'poNumber', message: 'Chuỗi' });
  } else if (status === 'MATCHED') {
    if (!poNumber) errors.push({ field: 'poNumber', message: 'Bắt buộc số PO khi chuyển sang MATCHED (BR-27)' });
    else if (poNumber.length > PO_NUMBER_MAX_LENGTH) errors.push({ field: 'poNumber', message: `Tối đa ${PO_NUMBER_MAX_LENGTH} ký tự` });
  } else if (poNumber) {
    errors.push({ field: 'poNumber', message: 'Chỉ dùng khi chuyển sang MATCHED' });
  }

  if (errors.length > 0) return { errors };
  return { status: status as TargetStatus, poNumber: status === 'MATCHED' ? poNumber : null };
}

/** BR-27a: chỉ đề nghị SENT đổi được trạng thái; MATCHED, EXPIRED, CANCELLED là trạng thái cuối. */
export const canChangeStatus = (current: RequestStatus) => current === 'SENT';
