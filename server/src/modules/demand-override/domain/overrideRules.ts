// Quy tắc thêm dòng nhu cầu tháng sửa tay (BR-05a, BR-05b, TASK-032): kiểm body, tháng được sửa, ngày áp dụng mặc định
// và giới hạn. Chọn dòng áp dụng tại C ở position/domain/demandOverride.ts. Hàm thuần: ngày là tham số 'YYYY-MM-DD'.
import type { ErrorDetail } from '../../../common/errors.js';
import { isoDate, parseIsoDate } from '../../import/domain/dates.js';
import { monthOf, type DemandOverrideLine } from '../../position/domain/demandOverride.js';

export const REASON_MAX_LENGTH = 250;
/** Trần số kg (DECIMAL(18,0) chứa được nhiều hơn; chặn số gõ nhầm quá lớn), như lệnh khóa hàng. */
export const MAX_DEMAND_KG = 999_999_999;

export interface NewOverrideInput {
  factoryId: number;
  materialId: number;
  /** Ngày 1 của tháng M. */
  periodMonth: string;
  /** null = mặc định theo BR-05b. */
  effectiveDate: string | null;
  /** null = bỏ sửa tay. */
  demandKg: number | null;
  reason: string;
}

/** Tháng dạng `YYYY-MM` (như tham số tháng khi nạp Forecast) hoặc `YYYY-MM-01` → ngày 1 của tháng; sai → null. */
export function parseMonth(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const m = /^(\d{4})-(\d{2})(?:-01)?$/.exec(value.trim());
  return m ? isoDate(Number(m[1]), Number(m[2]), 1) : null;
}

const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;
const ALLOWED = ['factoryId', 'materialId', 'periodMonth', 'effectiveDate', 'demandKg', 'reason'];

/** Body của POST /demand-overrides → dữ liệu đã chuẩn hóa, hoặc lỗi theo trường. */
export function parseNewOverride(body: Record<string, unknown>): { input: NewOverrideInput } | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (!ALLOWED.includes(k)) errors.push({ field: k, message: 'Không có trường này' });

  if (!positiveId(body.factoryId)) errors.push({ field: 'factoryId', message: 'Bắt buộc, số nguyên dương' });
  if (!positiveId(body.materialId)) errors.push({ field: 'materialId', message: 'Bắt buộc, số nguyên dương' });

  const periodMonth = parseMonth(body.periodMonth);
  if (!periodMonth) errors.push({ field: 'periodMonth', message: 'Bắt buộc, dạng YYYY-MM' });

  let effectiveDate: string | null = null;
  if (body.effectiveDate !== undefined && body.effectiveDate !== null) {
    effectiveDate = typeof body.effectiveDate === 'string' ? parseIsoDate(body.effectiveDate) : null;
    if (!effectiveDate) errors.push({ field: 'effectiveDate', message: 'Dạng YYYY-MM-DD' });
  }

  const kg = body.demandKg;
  if (!('demandKg' in body) || (kg !== null && (typeof kg !== 'number' || !Number.isInteger(kg) || kg < 0 || kg > MAX_DEMAND_KG))) {
    errors.push({ field: 'demandKg', message: 'Bắt buộc: số kg nguyên ≥ 0, hoặc null để bỏ sửa tay' });
  }

  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  if (reason.length === 0 || reason.length > REASON_MAX_LENGTH) {
    errors.push({ field: 'reason', message: `Bắt buộc, tối đa ${REASON_MAX_LENGTH} ký tự` });
  }

  if (errors.length > 0) return { errors };
  return {
    input: {
      factoryId: body.factoryId as number,
      materialId: body.materialId as number,
      periodMonth: periodMonth!,
      effectiveDate,
      demandKg: kg as number | null,
      reason,
    },
  };
}

const nextMonth = (month: string) => {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
};

/** BR-05b: sửa được tháng của ngày chốt mới nhất và tháng sau; tháng cũ chỉ xem. */
export const editableMonths = (latestSnapshotDate: string): string[] => {
  const m = monthOf(latestSnapshotDate);
  return [m, nextMonth(m)];
};

/** BR-05b: ngày áp dụng mặc định = max(ngày chốt mới nhất, ngày 1 của tháng). */
export const defaultEffectiveDate = (latestSnapshotDate: string, periodMonth: string) =>
  latestSnapshotDate > periodMonth ? latestSnapshotDate : periodMonth;

const dmy = (iso: string) => iso.split('-').reverse().join('/');

export type OverrideCheck =
  | { ok: { effectiveDate: string } }
  | { errors: ErrorDetail[] }
  /** Bỏ sửa tay khi (cặp, tháng) đang không có số sửa tay → 409. */
  | { conflict: string };

/**
 * Dòng mới có thêm được không (BR-05b), với `latestSnapshotDate` = ngày chốt mới nhất đã nạp (null: chưa nạp ngày nào)
 * và `latest` = dòng mới nhất hiện có của cùng (cặp, tháng).
 */
export function checkNewOverride(
  input: NewOverrideInput,
  latestSnapshotDate: string | null,
  latest: DemandOverrideLine | null,
): OverrideCheck {
  if (latestSnapshotDate === null) return { errors: [{ field: 'periodMonth', message: 'Chưa nạp ngày chốt nào nên chưa sửa được' }] };
  const months = editableMonths(latestSnapshotDate);
  if (!months.includes(input.periodMonth)) {
    return { errors: [{ field: 'periodMonth', message: `Chỉ sửa được tháng ${months.map((m) => m.slice(5, 7) + '/' + m.slice(0, 4)).join(' và ')}` }] };
  }
  const effectiveDate = input.effectiveDate ?? defaultEffectiveDate(latestSnapshotDate, input.periodMonth);
  if (monthOf(effectiveDate) !== input.periodMonth) {
    return { errors: [{ field: 'effectiveDate', message: 'Ngày áp dụng phải nằm trong tháng được sửa' }] };
  }
  // Không đặt ngày áp dụng sau ngày chốt mới nhất (tháng sau: chỉ ngày 1): ngày gõ nhầm về sau sẽ chặn mọi lần sửa
  // các ngày trước nó vì bảng chỉ thêm dòng (chủ dự án duyệt khi review TASK-032, 11/10/2026)
  const latestAllowed = defaultEffectiveDate(latestSnapshotDate, input.periodMonth);
  if (effectiveDate > latestAllowed) {
    return { errors: [{ field: 'effectiveDate', message: `Không được sau ${dmy(latestAllowed)} (ngày chốt mới nhất, hoặc ngày 1 của tháng sau)` }] };
  }
  if (latest && effectiveDate < latest.effectiveDate) {
    return { errors: [{ field: 'effectiveDate', message: `Không được sớm hơn ngày áp dụng của lần sửa gần nhất (${dmy(latest.effectiveDate)})` }] };
  }
  if (input.demandKg === null && (latest === null || latest.demandKg === null)) {
    return { conflict: 'Cặp này đang không có số sửa tay trong tháng, không có gì để bỏ' };
  }
  return { ok: { effectiveDate } };
}
