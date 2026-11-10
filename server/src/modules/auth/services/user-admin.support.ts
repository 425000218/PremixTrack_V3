// Phần dùng chung của các service quản lý tài khoản (F01b): người thao tác, tìm vai trò, đọc tài khoản, ghi nhật ký
// FAILURE khi bị từ chối (plan TASK-B02 D6: SUCCESS ghi trong SP cùng transaction; FAILURE ghi ở đây).
import type { AuditWriter } from '../../../common/audit/audit-writer.js';
import { ForbiddenError, NotFoundError, ValidationError, type ErrorDetail } from '../../../common/errors.js';
import { escalationDetails, ESCALATION_MESSAGE, excessPermissions } from '../domain/escalation.js';
import { UNKNOWN_ROLE } from '../domain/userRules.js';
import type { AuditActor, RoleRepository, RoleSummary, SessionUser, UserAccount, UserAccountRepository } from '../ports.js';

/** Người đang thao tác (đã qua Guard) + IP của request. */
export interface UserAdminActor {
  user: SessionUser;
  ipAddress: string | null;
}

export const USER_NOT_FOUND = 'Không có tài khoản này';

export function auditActor(actor: UserAdminActor): AuditActor {
  return { userId: actor.user.userId, username: actor.user.username, ipAddress: actor.ipAddress };
}

/** Vai trò phải có trong sys_Role (đặc tả 5.1); không có → 400 ở trường role. */
export async function findRole(roles: RoleRepository, roleCode: string): Promise<RoleSummary> {
  const role = await roles.findByCode(roleCode);
  if (!role) throw new ValidationError('Vai trò không tồn tại', [UNKNOWN_ROLE]);
  return role;
}

export async function requireAccount(accounts: UserAccountRepository, userId: number): Promise<UserAccount> {
  const account = await accounts.findById(userId);
  if (!account) throw new NotFoundError(USER_NOT_FOUND);
  return account;
}

/** Ghi nhật ký FAILURE rồi ném 403 (A7, tự thao tác — đặc tả 3.3, 3.4). */
export async function denyWithAudit(
  audit: AuditWriter,
  actor: UserAdminActor,
  action: string,
  entityKey: string,
  message: string,
  entityType = 'sys_User',
  details: ErrorDetail[] = [],
): Promise<never> {
  await audit.write({
    userId: actor.user.userId,
    username: actor.user.username,
    action,
    entityType,
    entityKey,
    result: 'FAILURE',
    detail: message,
    ipAddress: actor.ipAddress,
  });
  throw new ForbiddenError(message, details);
}

/**
 * BR-59 (Q-052 B): mọi mã quyền sắp cấp phải nằm trong quyền hiệu lực của người thao tác, nếu không → nhật ký FAILURE + 403
 * kèm danh sách mã vượt. ADMIN có đủ mọi mã (BR-58) nên không bao giờ bị chặn ở đây.
 */
export async function requirePermissionsWithinActor(
  audit: AuditWriter,
  actor: UserAdminActor,
  action: string,
  entityKey: string,
  granted: readonly string[],
  entityType: string,
): Promise<void> {
  const excess = excessPermissions(actor.user.permissions, granted);
  if (excess.length > 0) {
    await denyWithAudit(audit, actor, action, entityKey, `${ESCALATION_MESSAGE}: ${excess.join(', ')}`, entityType, escalationDetails(excess));
  }
}
