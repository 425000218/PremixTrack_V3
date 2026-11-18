// Câu báo lỗi của Đồng ý, Hủy, Hết hạn (US-SUP-14, AC-SUP-14.8 → .14): dịch theo mã lỗi lúc vẽ để đổi VI/EN vẫn đúng, luôn nói rõ đề nghị còn đang gửi.
// Lỗi khác (400, 403, 404) giữ nguyên văn server qua heldError (AC-ALL-04.4).
import { ApiError } from '../api/client';
import { held, heldError, type Held, type Msg } from '../purchase-requests/heldMessage';
import { classifyActionFailure } from './transferRequestLogic';

/** Lỗi của nút Đồng ý: 424 và mất kết nối đều cho bấm lại vì ERP chống trùng theo mã đề nghị (BR-68). */
export function heldApproveError(err: unknown, fallback: Msg): Held | null {
  if (!(err instanceof ApiError)) return held(fallback);
  const f = classifyActionFailure(err);
  if (f.kind === 'erp') {
    return held((m) => {
      const x = m.transferRequests.failure;
      return `${x[f.code]} ${x.stillSent} ${f.code === 'ERP_NOT_CONFIGURED' ? x.fixConfig : x.canRetry}`;
    });
  }
  if (f.kind === 'network') return held((m) => m.transferRequests.failure.network);
  if (f.kind === 'conflict') return held((m) => (f.transferNumber ? m.transferRequests.failure.conflictTo(f.transferNumber) : m.transferRequests.failure.conflict));
  return heldError(err, fallback);
}

/** Lỗi của Hủy, Hết hạn, Khớp TO: ERP không tra được thì đề nghị giữ nguyên (AC-SUP-14.13, .14). */
export function heldCloseError(err: unknown, fallback: Msg): Held | null {
  if (!(err instanceof ApiError)) return held(fallback);
  const f = classifyActionFailure(err);
  if (f.kind === 'erp') {
    return held((m) => {
      const x = m.transferRequests.failure;
      return `${x[f.code]} ${x.stillSent} ${f.code === 'ERP_NOT_CONFIGURED' ? x.fixConfig : x.closeRetry}`;
    });
  }
  if (f.kind === 'conflict' && f.transferNumber) return held((m) => m.transferRequests.failure.conflictTo(f.transferNumber as string));
  return heldError(err, fallback);
}
