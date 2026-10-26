// Phần dùng chung của các use case ghi trong module Danh mục (F02b): người thao tác cho nhật ký và kiểm phạm vi nhà máy (G5).
import { ForbiddenError } from '../../../common/errors.js';
import { canAccessFactory } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type AuditActor, type SessionUser } from '../../auth/ports.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export function actorOf(user: SessionUser, ipAddress: string | null): AuditActor {
  return { userId: user.userId, username: user.username, ipAddress };
}

/** Mặc định từ chối (G5): `canAccessFactory` trả false khi không xác định được phạm vi của tài khoản. */
export function assertFactoryInScope(user: SessionUser, factoryId: number): void {
  if (!canAccessFactory(toAuthUser(user), factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);
}
