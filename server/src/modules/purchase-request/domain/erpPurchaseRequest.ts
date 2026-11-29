// Quy tắc gửi đề nghị mua sang ERP giả lập MOCK_SV (US-SUP-07, AC-SUP-07.21 → .30): dựng thân lời gọi, đọc phản hồi, bảng thông báo theo mã.
// V3 chỉ GỬI thông tin; PO vẫn do người mua tạo ở ERP rồi về V3 qua file PO Pending và khớp như cũ (BR-27b, BR-27a): không tự tạo PO, không tự chuyển MATCHED.
// Hàm thuần: phản hồi ERP đi vào dạng `unknown` nên mọi trường đều được kiểm trước khi dùng; không có thời gian hệ thống, không I/O.

/** Mã đề nghị mua đúng dạng (BR-27: PR + yyMMdd + - + số thứ tự); chỉ mã đúng dạng mới vào đường dẫn tra cứu (chống SSRF). */
export const PURCHASE_REQUEST_CODE_RE = /^PR\d{6}-\d{3,}$/;
/** Mã lỗi nghiệp vụ của ERP được giữ lại để ghi nhật ký; chuỗi khác dạng này bị bỏ. */
const ERP_ERROR_CODE_RE = /^[A-Z][A-Z0-9_]{0,49}$/;
/** Số PO do người mua tạo trên ERP: chỉ nhận chuỗi ngắn, ký tự an toàn (hiện ra giao diện). */
const ERP_PO_NUMBER_RE = /^[A-Za-z0-9][A-Za-z0-9/_.-]{0,49}$/;
const ISO_INSTANT_RE = /^\d{4}-\d{2}-\d{2}(T[0-9:.]+(Z|[+-]\d{2}:\d{2})?)?$/;

export const ERP_PURCHASE_STATUSES = ['RECEIVED', 'PO_CREATED'] as const;
export type ErpPurchaseStatus = (typeof ERP_PURCHASE_STATUSES)[number];

/** Thân POST /purchase-requests (hợp đồng đã chốt với MOCK_SV 29/11/2026; không đổi tên trường). */
export interface ErpPurchaseRequestBody {
  requestCode: string;
  site: string;
  vendorAccount: string;
  lines: { itemCode: string; qty: number }[];
  needDate: string;
}

/** Phần của đề nghị mua dùng để dựng thân lời gọi. */
export interface ErpPurchaseSource {
  requestCode: string;
  factoryCode: string;
  supplierCode: string | null;
  materialCode: string;
  requestedQtyKg: number;
  needByDate: string | null;
}

/**
 * Đề nghị → thân lời gọi: site = mã nhà máy, vendorAccount = mã NCC, một dòng (mã NL, số kg), needDate = ngày cần.
 * Thiếu NCC hoặc ngày cần → null: ERP bắt buộc hai trường này nên không gửi (AC-SUP-07.24).
 */
export function toErpPurchaseRequestBody(r: ErpPurchaseSource): ErpPurchaseRequestBody | null {
  if (r.supplierCode === null || r.supplierCode === '' || r.needByDate === null || r.needByDate === '') return null;
  return {
    requestCode: r.requestCode,
    site: r.factoryCode,
    vendorAccount: r.supplierCode,
    lines: [{ itemCode: r.materialCode, qty: r.requestedQtyKg }],
    needDate: r.needByDate,
  };
}

/** Đề nghị mua phía ERP sau khi đã kiểm dạng. */
export interface ErpPurchaseRequest {
  requestCode: string;
  status: ErpPurchaseStatus;
  /** Số PO người mua đã tạo trên ERP; null khi chưa có. */
  poNo: string | null;
  /** Thời điểm ERP nhận (chuỗi ISO của ERP); null khi thiếu hoặc sai dạng. */
  receivedAt: string | null;
}

const asRecord = (v: unknown): Record<string, unknown> | null =>
  typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : null;

/** Đọc phần `request` trong phản hồi; sai mã đề nghị, trạng thái lạ, số PO sai dạng → null (phản hồi không đúng với đề nghị). */
export function parseErpPurchaseRequest(raw: unknown, expectedCode: string): ErpPurchaseRequest | null {
  const o = asRecord(raw);
  if (!o) return null;
  if (o.requestCode !== expectedCode) return null;
  if (typeof o.status !== 'string' || !(ERP_PURCHASE_STATUSES as readonly string[]).includes(o.status)) return null;
  let poNo: string | null = null;
  if (o.poNo !== null && o.poNo !== undefined && o.poNo !== '') {
    if (typeof o.poNo !== 'string' || !ERP_PO_NUMBER_RE.test(o.poNo)) return null;
    poNo = o.poNo;
  }
  const receivedAt = typeof o.receivedAt === 'string' && ISO_INSTANT_RE.test(o.receivedAt) ? o.receivedAt : null;
  return { requestCode: expectedCode, status: o.status as ErpPurchaseStatus, poNo, receivedAt };
}

/** Mã lỗi ERP giữ lại cho nhật ký; khác dạng → null. */
export const erpErrorCodeOf = (raw: unknown): string | null =>
  typeof raw === 'string' && ERP_ERROR_CODE_RE.test(raw) ? raw : null;

/** Mã lỗi khi ERP đã có đề nghị cùng mã nhưng khác nội dung (409 của hợp đồng). */
export const REQUEST_CODE_REUSED = 'REQUEST_CODE_REUSED';
/** Mã cục bộ: đề nghị thiếu NCC hoặc ngày cần, không gửi (AC-SUP-07.24). */
export const ERP_INCOMPLETE_REQUEST = 'ERP_INCOMPLETE_REQUEST';

export interface LocalizedText {
  vi: string;
  en: string;
}

/** Thông báo chung theo mã: không chứa địa chỉ, khóa hay thân phản hồi của ERP (giao diện dịch theo `code`). */
export const ERP_PURCHASE_ERROR_TEXT: Readonly<Record<string, LocalizedText>> = {
  ERP_NOT_CONFIGURED: {
    vi: 'Chưa cấu hình ERP, đề nghị chưa gửi sang ERP',
    en: 'The ERP is not configured, the request was not sent',
  },
  ERP_UNREACHABLE: {
    vi: 'Không kết nối được ERP, đề nghị chưa gửi sang ERP',
    en: 'Could not reach the ERP, the request was not sent',
  },
  ERP_TIMEOUT: {
    vi: 'ERP không trả lời kịp, chưa biết ERP đã nhận hay chưa. Bấm Gửi ERP lại sẽ không tạo trùng',
    en: 'The ERP did not answer in time, so it may or may not have the request. Sending again will not create a duplicate',
  },
  ERP_AUTH_REJECTED: { vi: 'ERP từ chối khóa truy cập', en: 'The ERP rejected the access key' },
  ERP_GATEWAY_AUTH_REJECTED: {
    vi: 'Cổng bảo mật từ chối truy cập tới ERP',
    en: 'The security gateway denied access to the ERP',
  },
  ERP_BAD_RESPONSE: {
    vi: 'ERP trả phản hồi không đúng với đề nghị',
    en: 'The ERP response does not match the request',
  },
  ERP_REJECTED: { vi: 'ERP từ chối nhận đề nghị', en: 'The ERP refused the request' },
  [REQUEST_CODE_REUSED]: {
    vi: 'ERP đã có đề nghị cùng mã nhưng khác nội dung, cần xử lý tay',
    en: 'The ERP already has this request code with different content and needs manual handling',
  },
  [ERP_INCOMPLETE_REQUEST]: {
    vi: 'Đề nghị chưa có NCC hoặc ngày cần nên chưa gửi sang ERP',
    en: 'The request has no supplier or need date, so it was not sent to the ERP',
  },
};

const UNKNOWN_ERROR_TEXT: LocalizedText = { vi: 'Lỗi khi gửi ERP', en: 'Error while sending to the ERP' };

export const erpPurchaseErrorText = (code: string): LocalizedText =>
  ERP_PURCHASE_ERROR_TEXT[code] ?? UNKNOWN_ERROR_TEXT;

/** Kết quả một lần gửi: SENT = ERP vừa nhận, REPLAY = ERP đã có từ trước (cùng nội dung), FAILED = chưa gửi được, NOT_CONFIGURED, INCOMPLETE. */
export const ERP_SEND_OUTCOMES = ['SENT', 'REPLAY', 'FAILED', 'NOT_CONFIGURED', 'INCOMPLETE'] as const;
export type ErpSendOutcome = (typeof ERP_SEND_OUTCOMES)[number];

export interface ErpSendResult {
  outcome: ErpSendOutcome;
  /** Mã lỗi (ERP_TIMEOUT, REQUEST_CODE_REUSED, …); null khi thành công. */
  code: string | null;
  /** Thông báo tiếng Việt theo mã; null khi thành công. */
  message: string | null;
  /** X-Request-Id của lần gọi (để đối chiếu nhật ký ERP); null khi không gọi. */
  correlationId: string | null;
  /** Đề nghị phía ERP khi gửi được. */
  erp: ErpPurchaseRequest | null;
}

export const sendSuccess = (erp: ErpPurchaseRequest, replay: boolean, correlationId: string): ErpSendResult => ({
  outcome: replay ? 'REPLAY' : 'SENT',
  code: null,
  message: null,
  correlationId,
  erp,
});

export const sendFailure = (
  outcome: Exclude<ErpSendOutcome, 'SENT' | 'REPLAY'>,
  code: string,
  correlationId: string | null,
): ErpSendResult => ({
  outcome,
  code,
  message: erpPurchaseErrorText(code).vi,
  correlationId,
  erp: null,
});

/** Trạng thái phía ERP hiện ở khung chi tiết: chưa cấu hình / chưa có / đã nhận / đã có PO / chưa rõ (lỗi hay quá giờ). */
export const ERP_VIEW_STATES = ['NOT_CONFIGURED', 'NOT_FOUND', 'RECEIVED', 'PO_CREATED', 'UNKNOWN'] as const;
export type ErpViewState = (typeof ERP_VIEW_STATES)[number];

export interface ErpStatusView {
  state: ErpViewState;
  poNo: string | null;
  receivedAt: string | null;
  correlationId: string | null;
}
