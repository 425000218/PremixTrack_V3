// Dòng thời gian của một đề nghị điều chuyển (F09, US-SUP-14; AC-SUP-14.25, .26, Q-114). Hàm thuần: nhận dữ liệu thô của usp_TransferRequest_GetTimeline,
// dựng sáu bước tạo → đồng ý → gửi ERP → nhận số TO → đã xuất → đã nhận. Mỗi lần gửi ERP là một mục riêng.
// Danh sách cho phép (Q-114): cột `Detail` chỉ được đọc để lấy mã lỗi, số TO, cờ gửi lại; không trường nào của nó đi thẳng ra API.
import { erpErrorText, ERP_TRANSFER_NUMBER_RE, type LocalizedText } from './erpTransfer.js';
import type { TransferRequestStatus } from './requestRules.js';

export interface TimelineRequestFacts {
  requestStatus: TransferRequestStatus;
  matchedTransferNumber: string | null;
  createdByName: string;
  /** UTC, ISO 8601. */
  createdAt: string;
}

export interface TimelineAuditRow {
  auditId: number;
  /** UTC, ISO 8601. */
  occurredAt: string;
  username: string;
  action: string;
  result: string;
  detail: string | null;
}

export interface TimelineTransferFacts {
  shippedDate: string | null;
  receivedDate: string | null;
}

export const TIMELINE_STEPS = ['CREATED', 'APPROVED', 'ERP_SEND', 'TO_RECEIVED', 'SHIPPED', 'RECEIVED'] as const;
export type TimelineStepKey = (typeof TIMELINE_STEPS)[number];
/** DONE xong; FAILED lần gửi lỗi; IN_PROGRESS đã gửi, chưa có kết quả; WAITING chưa tới; SKIPPED không còn xảy ra (đề nghị đã đóng hoặc khớp tay). */
export type TimelineStepState = 'DONE' | 'FAILED' | 'IN_PROGRESS' | 'WAITING' | 'SKIPPED';

export interface TimelineStep {
  step: TimelineStepKey;
  state: TimelineStepState;
  /** Người thực hiện; bước đã xuất, đã nhận ghi "ERP". */
  actor: string | null;
  /** Thời điểm UTC (ISO 8601). */
  occurredAt: string | null;
  /** Thời điểm theo APP_TIMEZONE, dạng YYYY-MM-DD HH:mm:ss. */
  occurredAtLocal: string | null;
  /** Bước đã xuất, đã nhận chỉ có ngày. */
  date: string | null;
  /** Số thứ tự lần gửi ERP, từ 1; chỉ có ở bước ERP_SEND. */
  attempt: number | null;
  transferNumber: string | null;
  idempotentReplay: boolean | null;
  errorCode: string | null;
  erpErrorCode: string | null;
  errorMessage: LocalizedText | null;
}

export type AutoIssueKind = 'AUTO_SHIP_BLOCKED' | 'AUTO_RECEIVE_BLOCKED' | 'AUTO_PROCESS_BLOCKED';

export interface TimelineAutoIssue {
  kind: AutoIssueKind;
  message: LocalizedText;
}

const AUTO_ISSUE_TEXT: Readonly<Record<AutoIssueKind, LocalizedText>> = {
  AUTO_SHIP_BLOCKED: { vi: 'ERP không tự xuất được TO vào ngày dự kiến', en: 'The ERP could not ship this TO automatically on the planned date' },
  AUTO_RECEIVE_BLOCKED: { vi: 'ERP không tự nhận được TO vào ngày dự kiến', en: 'The ERP could not receive this TO automatically on the planned date' },
  AUTO_PROCESS_BLOCKED: { vi: 'ERP báo TO không tự xử lý được', en: 'The ERP reported that this TO could not be processed automatically' },
};

/** Phân loại cảnh báo của ERP; nguyên văn có số tồn của nhà máy nên không trả ra API (Q-114, BR-66). */
export function classifyAutoIssue(text: string | null): TimelineAutoIssue | null {
  if (text === null) return null;
  const kind: AutoIssueKind = text.startsWith('Không tự xuất') ? 'AUTO_SHIP_BLOCKED' : text.startsWith('Không tự nhận') ? 'AUTO_RECEIVE_BLOCKED' : 'AUTO_PROCESS_BLOCKED';
  return { kind, message: AUTO_ISSUE_TEXT[kind] };
}

const SAFE_CODE_RE = /^[A-Z][A-Z0-9_]{0,49}$/;

/** Chỉ lấy các trường được phép từ Detail; JSON hỏng → rỗng, không làm hỏng cả dòng thời gian. */
function readDetail(detail: string | null): { errorCode: string | null; erpErrorCode: string | null; transferNumber: string | null; idempotentReplay: boolean | null; newStatus: string | null; newTransferNumber: string | null } {
  let d: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(detail ?? '{}');
    if (typeof parsed === 'object' && parsed !== null) d = parsed as Record<string, unknown>;
  } catch {
    d = {};
  }
  const code = (v: unknown) => (typeof v === 'string' && SAFE_CODE_RE.test(v) ? v : null);
  const toNumber = (v: unknown) => (typeof v === 'string' && v.length <= 30 && ERP_TRANSFER_NUMBER_RE.test(v) ? v : null);
  const next = (typeof d.new === 'object' && d.new !== null ? d.new : {}) as Record<string, unknown>;
  return {
    errorCode: code(d.errorCode),
    erpErrorCode: code(d.erpErrorCode),
    transferNumber: toNumber(d.transferNumber),
    idempotentReplay: typeof d.idempotentReplay === 'boolean' ? d.idempotentReplay : null,
    newStatus: code(next.requestStatus),
    newTransferNumber: typeof next.matchedTransferNumber === 'string' ? next.matchedTransferNumber.slice(0, 30) : null,
  };
}

/** Thời điểm UTC → giờ địa phương theo múi giờ của ứng dụng (AC-SUP-14.25). */
export function formatLocalDateTime(iso: string, timeZone: string): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(at);
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}:${p.second}`;
}

export function buildTimeline(input: {
  request: TimelineRequestFacts;
  audit: readonly TimelineAuditRow[];
  transfer: TimelineTransferFacts | null;
  timeZone: string;
}): TimelineStep[] {
  const { request, audit, transfer, timeZone } = input;
  const closed = request.requestStatus === 'CANCELLED' || request.requestStatus === 'EXPIRED';
  const matched = request.requestStatus === 'MATCHED';

  const blank = (step: TimelineStepKey, state: TimelineStepState): TimelineStep => ({
    step,
    state,
    actor: null,
    occurredAt: null,
    occurredAtLocal: null,
    date: null,
    attempt: null,
    transferNumber: null,
    idempotentReplay: null,
    errorCode: null,
    erpErrorCode: null,
    errorMessage: null,
  });
  const at = (step: TimelineStepKey, state: TimelineStepState, actor: string, occurredAt: string): TimelineStep => ({
    ...blank(step, state),
    actor,
    occurredAt,
    occurredAtLocal: formatLocalDateTime(occurredAt, timeZone),
  });
  /** Bước chưa có dữ liệu: đề nghị đã đóng hoặc đã khớp bằng đường khác thì không còn chờ. */
  const pending = (step: TimelineStepKey, skipWhenMatched: boolean) => blank(step, closed || (matched && skipWhenMatched) ? 'SKIPPED' : 'WAITING');

  const created = at('CREATED', 'DONE', request.createdByName, request.createdAt);

  const approveRow = audit.find((a) => a.action === 'transfer-request.approve');
  const approved = approveRow ? at('APPROVED', 'DONE', approveRow.username, approveRow.occurredAt) : pending('APPROVED', true);

  // Ghép mỗi lần gửi với kết quả đến sau, theo thứ tự nhật ký. Kết quả không có lần gửi tương ứng (Hủy tra thấy TO, Q-108) không tạo mục gửi nếu là SUCCESS.
  const attempts: TimelineStep[] = [];
  let toStep: TimelineStep | null = null;
  const open: TimelineStep[] = [];
  for (const row of audit) {
    if (row.action === 'transfer-request.erp-send') {
      const entry: TimelineStep = { ...at('ERP_SEND', 'IN_PROGRESS', row.username, row.occurredAt), attempt: attempts.length + 1 };
      attempts.push(entry);
      open.push(entry);
    } else if (row.action === 'transfer-request.erp-result') {
      const d = readDetail(row.detail);
      const success = row.result === 'SUCCESS';
      const entry = open.shift() ?? null;
      if (success) {
        if (entry) Object.assign(entry, { state: 'DONE', idempotentReplay: d.idempotentReplay });
        toStep = { ...at('TO_RECEIVED', 'DONE', row.username, row.occurredAt), transferNumber: d.newTransferNumber ?? request.matchedTransferNumber, idempotentReplay: d.idempotentReplay };
      } else {
        const code = d.errorCode ?? 'ERP_BAD_RESPONSE';
        const failure = { state: 'FAILED' as const, errorCode: code, erpErrorCode: d.erpErrorCode, errorMessage: erpErrorText(code), transferNumber: d.transferNumber };
        if (entry) Object.assign(entry, failure);
        else attempts.push({ ...at('ERP_SEND', 'FAILED', row.username, row.occurredAt), ...failure, attempt: attempts.length + 1 });
      }
    } else if (row.action === 'transfer-request.status') {
      // Khớp TO bằng tay (AC-SUP-13.8): vẫn là bước "nhận số TO" nhưng không qua ERP.
      const d = readDetail(row.detail);
      if (d.newStatus === 'MATCHED') toStep = { ...at('TO_RECEIVED', 'DONE', row.username, row.occurredAt), transferNumber: d.newTransferNumber ?? request.matchedTransferNumber };
    }
  }

  const sends = attempts.length > 0 ? attempts : [pending('ERP_SEND', true)];
  const toReceived = toStep ?? pending('TO_RECEIVED', false);
  const erpDate = (step: TimelineStepKey, date: string | null): TimelineStep => (date === null ? pending(step, false) : { ...blank(step, 'DONE'), actor: 'ERP', date });
  return [created, approved, ...sends, toReceived, erpDate('SHIPPED', transfer?.shippedDate ?? null), erpDate('RECEIVED', transfer?.receivedDate ?? null)];
}
