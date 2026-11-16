// Phạm vi nhà máy của đề nghị điều chuyển (BR-66, G5), dùng chung cho các service. Hàm thuần trên AuthUser, không đọc CSDL.
import { ForbiddenError } from '../../../common/errors.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { TransferRequestRecord } from '../ports.js';

export const ALL_SCOPE_REQUIRED = 'Chức năng này cần phạm vi mọi nhà máy (BR-66)';
export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';
export const REQUEST_OUT_OF_SCOPE = 'Đề nghị điều chuyển ngoài phạm vi được giao';

/** BR-66: đề xuất nguồn, tạo, đổi trạng thái, xuất cần phạm vi ALL (đề xuất lộ tồn của nhà máy khác). Phạm vi ASSIGNED → 403. */
export function requireAllFactories(user: AuthUser): void {
  if (factoryScope(user) !== null) throw new ForbiddenError(ALL_SCOPE_REQUIRED);
}

/** BR-66: xem đề nghị khi nhà máy cho HOẶC nhà máy nhận thuộc phạm vi của người dùng. */
export const canSeeRequest = (user: AuthUser, request: Pick<TransferRequestRecord, 'fromFactoryId' | 'toFactoryId'>): boolean =>
  canAccessFactory(user, request.fromFactoryId) || canAccessFactory(user, request.toFactoryId);

/** Tham số `onlyUserId` của SP: null = không giới hạn (ALL), ngược lại SP lọc theo nhà máy gán của tài khoản. */
export const onlyUserIdOf = (user: AuthUser): number | null => (factoryScope(user) === null ? null : user.userId);
