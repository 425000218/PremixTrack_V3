// Luồng Chuyển hàng từ chi tiết cặp (F09, US-SUP-15; BR-71, BR-72, BR-73): NƠI DUY NHẤT tính trần, mức giữ, phần còn lại và điều kiện phải xác nhận (G3, G4).
// Hàm thuần: tồn khả dụng, tiêu hao/ngày, ngưỡng Cảnh báo hiệu lực do domain của `position` đã tính, truyền vào qua DonorFacts; "hôm nay" là tham số (G9).
import type { ErrorDetail } from '../../../common/errors.js';
import { parseCreateBody, type NewTransferRequest } from './requestRules.js';
import { donorSurplusKg, type DonorFacts } from './transferSuggestion.js';

export const MANUAL_DIRECTIONS = ['OUT', 'IN'] as const;
export type ManualDirection = (typeof MANUAL_DIRECTIONS)[number];

/** Gom 6 chữ số để sai số dấu phẩy động không biến 1.500 thành 1.499,9999999 (cùng cách donorSurplusKg). */
const clean = (kg: number) => Math.round(kg * 1e6) / 1e6;
/** Số trả ra API: tối đa 2 chữ số lẻ. */
const shown = (kg: number) => Math.round(kg * 100) / 100;

/** Lượng còn sau khi trừ phần đang giữ chỗ; cặp không có số tồn ở ngày chốt coi như 0 (BR-72). */
const balanceKg = (donor: DonorFacts) => (donor.hasStock ? donor.availableKg - donor.sentOutKg - donor.plannedOutKg : 0);

/** BR-72: trần = max(0, tồn khả dụng − đề nghị SENT đi − TO Created có ngày xuất dự kiến đi), lấy phần nguyên kg. */
export function donorCapKg(donor: DonorFacts): number {
  return Math.max(0, Math.floor(clean(balanceKg(donor))));
}

/** BR-73: mức giữ = số ngày Cảnh báo hiệu lực × tiêu hao/ngày; tiêu hao 0 (NO_DEMAND) thì mức giữ 0. */
export function warningReserveKg(donor: DonorFacts): number {
  return clean(donor.warningDays * donor.dailyKgExact);
}

/** BR-73: còn lại sau khi chuyển `kg`. */
export function remainingAfterKg(donor: DonorFacts, kg: number): number {
  return clean(balanceKg(donor) - kg);
}

/** BR-73: phải xác nhận khi còn lại < mức giữ; đúng bằng mức giữ thì không (cùng dấu `<` của BR-10). */
export function needsBelowWarningConfirmation(donor: DonorFacts, kg: number): boolean {
  return remainingAfterKg(donor, kg) < warningReserveKg(donor);
}

/** Bộ số của một nhà máy cho trả ra hộp thoại: giao diện chỉ hiển thị, không tính lại (G3, AC-SUP-15.24). */
export interface ManualDonorFigures {
  capKg: number;
  /** dư(D) theo công thức BR-60, không lọc NO_DEMAND. */
  surplusKg: number;
  warningReserveKg: number;
  /** Nhãn "Chưa có tồn" ở danh sách nhà máy nhận (AC-SUP-15.26). Bên nhận không cần có tồn (BR-71). */
  noStock: boolean;
}

/** Chưa có tồn: không có dòng On Hand ở ngày chốt (BR-15c) hoặc tồn khả dụng (BR-03) ≤ 0. Chỉ để hiển thị, không chặn chọn làm nơi nhận. */
export function hasNoStock(donor: DonorFacts): boolean {
  return !donor.hasStock || donor.availableKg <= 0;
}

export function manualDonorFigures(donor: DonorFacts): ManualDonorFigures {
  return { capKg: donorCapKg(donor), surplusKg: donorSurplusKg(donor), warningReserveKg: shown(warningReserveKg(donor)), noStock: hasNoStock(donor) };
}

export interface ManualImpact {
  requestedQtyKg: number;
  remainingKg: number;
  warningReserveKg: number;
  capKg: number;
  belowWarning: boolean;
}

export type ManualCheck = { ok: true; impact: ManualImpact } | { ok: false; errors: ErrorDetail[]; message: string };

/** BR-72 rồi BR-73: cờ xác nhận không vượt được trần. */
export function checkManualTransfer(donor: DonorFacts, kg: number, confirmed: boolean): ManualCheck {
  const capKg = donorCapKg(donor);
  if (kg > capKg) {
    return {
      ok: false,
      message: 'Số kg vượt trần của nhà máy cho',
      errors: [
        { field: 'requestedQtyKg', message: `Vượt trần của nhà máy cho (BR-72); tối đa ${capKg} kg` },
        { field: 'maxKg', message: String(capKg) },
      ],
    };
  }
  const impact: ManualImpact = {
    requestedQtyKg: kg,
    remainingKg: shown(remainingAfterKg(donor, kg)),
    warningReserveKg: shown(warningReserveKg(donor)),
    capKg,
    belowWarning: needsBelowWarningConfirmation(donor, kg),
  };
  if (impact.belowWarning && !confirmed) {
    return {
      ok: false,
      message: 'Cần xác nhận vì nhà máy cho xuống dưới mức Cảnh báo',
      errors: [
        { field: 'confirmBelowWarning', message: `Nhà máy cho còn ${impact.remainingKg} kg, dưới mức giữ ${impact.warningReserveKg} kg; cần xác nhận (BR-73)` },
        { field: 'requestedQtyKg', message: String(impact.requestedQtyKg) },
        { field: 'remainingKg', message: String(impact.remainingKg) },
        { field: 'warningReserveKg', message: String(impact.warningReserveKg) },
        { field: 'capKg', message: String(impact.capKg) },
      ],
    };
  }
  return { ok: true, impact };
}

/** Ngữ cảnh ghi vào nhật ký `transfer-request.create` (BR-53, BR-73); luôn ngắn hơn 400 ký tự của @AuditContext. */
export function manualAuditContext(direction: ManualDirection, viewedFactoryId: number, impact: ManualImpact): string {
  return JSON.stringify({
    flow: 'MANUAL',
    direction,
    viewedFactoryId,
    requestedQtyKg: impact.requestedQtyKg,
    capKg: impact.capKg,
    warningReserveKg: impact.warningReserveKg,
    remainingKg: impact.remainingKg,
    belowWarningConfirmed: impact.belowWarning,
  });
}

export interface ManualTransferCommand {
  factoryId: number;
  partnerFactoryId: number;
  direction: ManualDirection;
  confirmBelowWarning: boolean;
  request: NewTransferRequest;
}

const BODY_FIELDS = ['factoryId', 'partnerFactoryId', 'direction', 'materialId', 'requestedQtyKg', 'needByDate', 'confirmBelowWarning'];
const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** Body của POST /transfer-requests/manual → lệnh đã chuẩn hóa, hoặc lỗi theo trường (AC-SUP-15.14). Số kg và ngày cần dùng lại quy tắc của parseCreateBody. */
export function parseManualBody(body: Record<string, unknown>, today: string, defaultNeedBy: string): ManualTransferCommand | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (!BODY_FIELDS.includes(k)) errors.push({ field: k, message: 'Không có trường này' });
  for (const f of ['factoryId', 'partnerFactoryId', 'materialId']) if (!positiveId(body[f])) errors.push({ field: f, message: 'Bắt buộc, số nguyên dương' });
  if (positiveId(body.factoryId) && body.factoryId === body.partnerFactoryId) errors.push({ field: 'partnerFactoryId', message: 'Nhà máy còn lại phải khác nhà máy đang xem (BR-71)' });

  const direction = body.direction;
  const validDirection = typeof direction === 'string' && (MANUAL_DIRECTIONS as readonly string[]).includes(direction);
  if (!validDirection) errors.push({ field: 'direction', message: `Một trong ${MANUAL_DIRECTIONS.join(', ')} (BR-71)` });
  if (body.confirmBelowWarning !== undefined && typeof body.confirmBelowWarning !== 'boolean') errors.push({ field: 'confirmBelowWarning', message: 'Phải là true hoặc false (BR-73)' });

  const out = direction !== 'IN';
  const parsed = parseCreateBody(
    {
      fromFactoryId: out ? body.factoryId : body.partnerFactoryId,
      toFactoryId: out ? body.partnerFactoryId : body.factoryId,
      materialId: body.materialId,
      requestedQtyKg: body.requestedQtyKg,
      needByDate: body.needByDate,
    },
    today,
    defaultNeedBy,
  );
  if ('errors' in parsed) errors.push(...parsed.errors.filter((e) => e.field === 'requestedQtyKg' || e.field === 'needByDate'));

  if (errors.length > 0 || 'errors' in parsed) return { errors };
  return {
    factoryId: body.factoryId as number,
    partnerFactoryId: body.partnerFactoryId as number,
    direction: direction as ManualDirection,
    confirmBelowWarning: body.confirmBelowWarning === true,
    request: parsed,
  };
}
