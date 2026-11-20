// Phạm vi nhà máy của báo cáo (BR-75, G5), dùng chung mọi báo cáo. Hàm thuần trên AuthUser, không đọc CSDL: quyền và nhà máy gán
// đã đọc lại mỗi request (A6). SP lọc bằng `@OnlyUserID`, service kiểm lại `factoryId` ở đây trước khi gọi.
import { ForbiddenError } from '../../../common/errors.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { ReportScope } from '../ports.js';

export const REPORT_NO_FACTORY = 'Tài khoản chưa được gán nhà máy nào';
export const REPORT_FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

/**
 * AC-RPT-00.3: phạm vi ALL → mọi nhà máy; ASSIGNED → chỉ nhà máy gán. Tài khoản ASSIGNED không có nhà máy nào → 403 (mặc định từ chối);
 * `factoryId` ngoài phạm vi → 403.
 */
export function resolveReportScope(user: AuthUser, factoryId?: number | null): ReportScope {
  const assigned = factoryScope(user);
  if (assigned !== null && assigned.length === 0) throw new ForbiddenError(REPORT_NO_FACTORY);
  if (factoryId != null && !canAccessFactory(user, factoryId)) throw new ForbiddenError(REPORT_FACTORY_OUT_OF_SCOPE);
  return { onlyUserId: assigned === null ? null : user.userId, factoryId: factoryId ?? null };
}
