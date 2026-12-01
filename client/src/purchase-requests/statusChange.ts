// Khi nào chip trạng thái ở Đề nghị mua bấm được (AC-SUP-07.34): có quyền đổi VÀ dòng còn ở trạng thái chưa phải trạng thái cuối.
// Chỉ để ẩn, hiện nút; server vẫn kiểm quyền và vòng đời (BR-27, BR-27a). Hàm thuần để test import thẳng.
import type { NeedStatus } from './purchaseNeedApi';
import type { RequestStatus } from './purchaseRequestApi';

export const canChangeRequest = (canStatus: boolean, status: RequestStatus): boolean => canStatus && status === 'SENT';

export const canChangeNeed = (canEdit: boolean, status: NeedStatus): boolean => canEdit && status === 'WAITING';

/** Khóa của "dòng vừa đổi trạng thái": gồm cả trạng thái mới, nên chỉ khớp sau khi bảng tải lại số mới (AC-SUP-07.35). */
export const flashKey = (id: number, status: RequestStatus | NeedStatus): string => `${id}:${status}`;
