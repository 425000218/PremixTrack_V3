// Quy tắc của thao tác Đồng ý tạo TO (F09, US-SUP-14; BR-67, BR-68, Q-109, Q-117): kiểm ngày xuất dự kiến, ngày nhận dự kiến, đọc và đối chiếu phản hồi ERP,
// bảng thông báo lỗi. Hàm thuần: "hôm nay" là tham số (G9); phản hồi ERP đi vào dạng `unknown` nên mọi trường đều được kiểm trước khi dùng.
import { FailedDependencyError, type ErrorDetail, type UpstreamErrorCode } from '../../../common/errors.js';
import { addDays, parseIsoDate } from '../../import/domain/dates.js';

/** Số TO do MOCK_SV sinh (BR-67). */
export const ERP_TRANSFER_NUMBER_RE = /^HQ\/TO\/99\d{6}$/;
/** Mã lỗi nghiệp vụ của ERP được giữ lại để ghi nhật ký; chuỗi khác dạng này bị bỏ (BR-53). */
const ERP_ERROR_CODE_RE = /^[A-Z][A-Z0-9_]{0,49}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
/** Số kg của ERP có 3 chữ số lẻ; lệch dưới mức này coi là bằng nhau. */
const QTY_TOLERANCE_KG = 0.0005;

/** Mã lỗi ghi nhật ký khi ERP đã có TO nhưng V3 không gắn được (đề nghị vừa bị hủy, hoặc số TO đã thuộc đề nghị khác; Q-108). */
export const ERP_TRANSFER_CONFLICT = 'ERP_TRANSFER_CONFLICT';

export interface LocalizedText {
  vi: string;
  en: string;
}

/** Thông báo chung theo mã lỗi: không chứa địa chỉ, khóa hay thân phản hồi của ERP (AC-SUP-14.8, .26). */
export const ERP_ERROR_TEXT: Readonly<Record<string, LocalizedText>> = {
  ERP_NOT_CONFIGURED: { vi: 'Chưa cấu hình nguồn ghi ERP', en: 'The ERP write source is not configured' },
  ERP_UNREACHABLE: { vi: 'Không kết nối được ERP, đề nghị vẫn đang gửi', en: 'Could not reach the ERP, the request stays open' },
  ERP_TIMEOUT: {
    vi: 'ERP không trả lời kịp, chưa biết TO đã được tạo hay chưa. Bấm Đồng ý lại sẽ không tạo trùng',
    en: 'The ERP did not answer in time, so the TO may or may not exist. Approving again will not create a duplicate',
  },
  ERP_AUTH_REJECTED: { vi: 'ERP từ chối khóa truy cập', en: 'The ERP rejected the access key' },
  ERP_GATEWAY_AUTH_REJECTED: { vi: 'Cổng bảo mật từ chối truy cập tới ERP', en: 'The security gateway denied access to the ERP' },
  ERP_BAD_RESPONSE: { vi: 'ERP trả phản hồi không đúng với đề nghị', en: 'The ERP response does not match the request' },
  ERP_REJECTED: { vi: 'ERP từ chối tạo TO', en: 'The ERP refused to create the TO' },
  [ERP_TRANSFER_CONFLICT]: { vi: 'ERP đã có TO nhưng không gắn được vào đề nghị, cần xử lý tay', en: 'The ERP has a TO that could not be linked to this request and needs manual handling' },
};

const UNKNOWN_ERROR_TEXT: LocalizedText = { vi: 'Lỗi khi gửi ERP', en: 'Error while sending to the ERP' };

export const erpErrorText = (code: string): LocalizedText => ERP_ERROR_TEXT[code] ?? UNKNOWN_ERROR_TEXT;

/** Lỗi 424 với thông báo chung của mã (tiếng Việt, giao diện dịch theo `code`). */
export const erpFailure = (code: UpstreamErrorCode): FailedDependencyError => new FailedDependencyError(erpErrorText(code).vi, code);

/** ERP từ chối nghiệp vụ (AC-SUP-14.9): 424 `ERP_REJECTED`, kèm mã của ERP để ghi nhật ký. */
export class ErpRejectedError extends FailedDependencyError {
  readonly erpErrorCode: string | null;

  constructor(erpErrorCode: unknown) {
    super(erpErrorText('ERP_REJECTED').vi, 'ERP_REJECTED');
    this.erpErrorCode = typeof erpErrorCode === 'string' && ERP_ERROR_CODE_RE.test(erpErrorCode) ? erpErrorCode : null;
  }
}

/** Body của POST /transfer-requests/:id/approve (AC-SUP-14.4): ngày xuất dự kiến bắt buộc, đúng dạng, không trước hôm nay (BR-67, G9). */
export function parseApproveBody(body: Record<string, unknown>, today: string): { plannedShipDate: string } | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) if (k !== 'plannedShipDate') errors.push({ field: k, message: 'Không có trường này' });
  const raw = body.plannedShipDate;
  const date = typeof raw === 'string' && ISO_DATE_RE.test(raw) ? parseIsoDate(raw) : null;
  if (raw === undefined || raw === null || raw === '') errors.push({ field: 'plannedShipDate', message: 'Bắt buộc chọn ngày xuất dự kiến (BR-67)' });
  else if (date === null) errors.push({ field: 'plannedShipDate', message: 'Dạng YYYY-MM-DD' });
  else if (date < today) errors.push({ field: 'plannedShipDate', message: 'Không được trước hôm nay (BR-67)' });
  return errors.length > 0 || date === null ? { errors } : { plannedShipDate: date };
}

/** Ngày nhận dự kiến gửi ERP = ngày xuất dự kiến + TransferLeadDays (Q-112). */
export const plannedReceiveDateOf = (plannedShipDate: string, transferLeadDays: number): string => addDays(plannedShipDate, transferLeadDays);

/** Ngày điền sẵn ở hộp Đồng ý = max(hôm nay, ngày cần − TransferLeadDays) (Q-117 e). */
export function defaultPlannedShipDate(today: string, needByDate: string, transferLeadDays: number): string {
  const latest = addDays(needByDate, -transferLeadDays);
  return latest < today ? today : latest;
}

export const ERP_TO_STATUSES = ['Created', 'Shipped', 'Received', 'Cancelled'] as const;
export type ErpToStatus = (typeof ERP_TO_STATUSES)[number];

/** TO của ERP sau khi đã kiểm dạng. */
export interface ErpTransferOrder {
  transferNumber: string;
  status: ErpToStatus;
  fromFactoryCode: string;
  toFactoryCode: string;
  /** Ngày ERP ghi nhận TO; dùng làm ngày giao dịch khi tra theo mã đề nghị (Q-108). */
  createdDate: string | null;
  plannedShipDate: string | null;
  plannedReceiveDate: string | null;
  lines: { itemCode: string; qtyKg: number }[];
  /** Cảnh báo tự xuất, tự nhận của ERP; chỉ dùng để phân loại, không trả nguyên văn ra API (AC-SUP-14.26). */
  autoIssue: string | null;
}

const asRecord = (v: unknown): Record<string, unknown> | null => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null);

/** Ngày hợp lệ, null khi trống; `undefined` khi có giá trị nhưng sai dạng. */
function optionalDate(v: unknown): string | null | undefined {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v !== 'string' || !ISO_DATE_RE.test(v)) return undefined;
  return parseIsoDate(v) ?? undefined;
}

/** Đọc phần `to` trong phản hồi ERP; thiếu số TO, số TO sai dạng hoặc trường sai kiểu → null (AC-SUP-14.10). */
export function parseErpTransferOrder(raw: unknown): ErpTransferOrder | null {
  const o = asRecord(raw);
  if (!o) return null;
  const { toNo, status, from, to, lines } = o;
  if (typeof toNo !== 'string' || !ERP_TRANSFER_NUMBER_RE.test(toNo)) return null;
  if (typeof status !== 'string' || !(ERP_TO_STATUSES as readonly string[]).includes(status)) return null;
  if (typeof from !== 'string' || typeof to !== 'string' || !Array.isArray(lines)) return null;
  const createdDate = optionalDate(o.createdDate);
  const plannedShipDate = optionalDate(o.plannedShipDate);
  const plannedReceiveDate = optionalDate(o.plannedReceiveDate);
  if (createdDate === undefined || plannedShipDate === undefined || plannedReceiveDate === undefined) return null;

  const parsedLines: ErpTransferOrder['lines'] = [];
  for (const line of lines) {
    const l = asRecord(line);
    if (!l || typeof l.itemCode !== 'string' || typeof l.qty !== 'number' || !Number.isFinite(l.qty)) return null;
    parsedLines.push({ itemCode: l.itemCode, qtyKg: l.qty });
  }
  return {
    transferNumber: toNo,
    status: status as ErpToStatus,
    fromFactoryCode: from,
    toFactoryCode: to,
    createdDate,
    plannedShipDate,
    plannedReceiveDate,
    lines: parsedLines,
    autoIssue: typeof o.autoIssue === 'string' && o.autoIssue !== '' ? o.autoIssue : null,
  };
}

/** Ngày giao dịch trong phản hồi POST; sai dạng hoặc thiếu → null (SP cần ngày này cho lần ghi ERP_API, BR-70). */
export const parseErpTransactionDate = (raw: unknown): string | null => optionalDate(raw) ?? null;

export interface ErpOrderExpectation {
  fromFactoryCode: string;
  toFactoryCode: string;
  materialCode: string;
  requestedQtyKg: number;
}

/** AC-SUP-14.10: TO của ERP phải đúng nhà máy cho, nhà máy nhận, một dòng đúng nguyên liệu và số kg, và chưa bị hủy trên ERP. */
export function orderMatchesRequest(order: ErpTransferOrder, expected: ErpOrderExpectation): boolean {
  if (order.status === 'Cancelled') return false;
  if (order.fromFactoryCode !== expected.fromFactoryCode || order.toFactoryCode !== expected.toFactoryCode) return false;
  if (order.lines.length !== 1) return false;
  const [line] = order.lines;
  return line.itemCode === expected.materialCode && Math.abs(line.qtyKg - expected.requestedQtyKg) < QTY_TOLERANCE_KG;
}
