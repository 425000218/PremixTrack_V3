// Bước trạng thái của một Đề nghị mua (US-SUP-07, BR-27, BR-27a, AC-SUP-07.12 → .16). Hàm thuần, chỉ ĐỔI trạng thái server trả
// thành vị trí trên thanh bước để vẽ; không suy ra, không tính trạng thái (G3).
// Vòng đời thật: tạo là SENT ngay (không có bước "Đã tạo" riêng); SENT → MATCHED (kèm số PO), hoặc SENT → EXPIRED / CANCELLED
// (đổi tay, không tự hết hạn). Ba trạng thái sau là trạng thái cuối. Nhánh EXPIRED / CANCELLED thay bước "Đã có PO", không vẽ như bước tiến.
import type { RequestStatus } from './purchaseRequestApi';

/** done = đã qua; current = đang ở đây; upcoming = chưa tới; ended = nhánh kết thúc không thành (hết hạn, hủy). */
export type StepState = 'done' | 'current' | 'upcoming' | 'ended';
export interface RequestStep {
  key: RequestStatus;
  state: StepState;
}

export function requestSteps(status: RequestStatus): RequestStep[] {
  if (status === 'SENT') return [{ key: 'SENT', state: 'current' }, { key: 'MATCHED', state: 'upcoming' }];
  if (status === 'MATCHED') return [{ key: 'SENT', state: 'done' }, { key: 'MATCHED', state: 'done' }];
  return [{ key: 'SENT', state: 'done' }, { key: status, state: 'ended' }];
}

/** Vị trí (1-based) của bước nổi bật, dùng cho nhãn đọc màn hình của bản thu gọn. */
export function currentPosition(steps: RequestStep[]): number {
  const i = steps.findIndex((s) => s.state === 'current' || s.state === 'ended');
  return i === -1 ? steps.length : i + 1;
}
