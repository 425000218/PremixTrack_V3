// Quy tắc tài khoản (FEATURE-01, TASK-021, TASK-039): kiểm dữ liệu nhập và giới hạn khi sửa tài khoản.
// Hàm thuần; service gọi rồi ném ValidationError / ForbiddenError.
import type { ErrorDetail } from '../../../common/errors.js';
import type { FactoryScope, RoleCode } from './AuthUser.js';
import { ADMIN_ROLE } from './permissions.js';

/** Mật khẩu tối thiểu 8 ký tự (FEATURE-01, chủ dự án chốt 10/10/2026). */
export const MIN_PASSWORD_LENGTH = 8;

const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,50}$/;

export function checkUsername(username: string): ErrorDetail[] {
  return USERNAME_PATTERN.test(username)
    ? []
    : [{ field: 'username', message: '3–50 ký tự: chữ không dấu, số, dấu chấm, gạch dưới, gạch ngang' }];
}

export function checkPassword(password: unknown, field = 'password'): ErrorDetail[] {
  return typeof password === 'string' && password.length >= MIN_PASSWORD_LENGTH
    ? []
    : [{ field, message: `Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự` }];
}

/** Họ tên bắt buộc (≤ 150); email tùy chọn (≤ 200, có @). */
export function checkProfile(fullName: string, email: string | null): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  if (fullName.length === 0 || fullName.length > 150) details.push({ field: 'fullName', message: 'Bắt buộc, tối đa 150 ký tự' });
  if (email !== null && (email.length > 200 || !email.includes('@'))) details.push({ field: 'email', message: 'Email không hợp lệ' });
  return details;
}

/** Mã vai trò phải là chuỗi khác rỗng; vai trò có trong sys_Role hay không do service kiểm (RoleRepository). */
export function checkRole(role: unknown): ErrorDetail[] {
  return typeof role === 'string' && role.length > 0 ? [] : [{ field: 'role', message: 'Bắt buộc chọn vai trò' }];
}

export const UNKNOWN_ROLE: ErrorDetail = { field: 'role', message: 'Vai trò không tồn tại' };

/** Vai trò phạm vi ASSIGNED phải có ít nhất một nhà máy (AC-01.05, AC-T39.03); phạm vi ALL không cần. */
export function checkFactoryScope(scope: FactoryScope, factoryIds: number[]): ErrorDetail[] {
  return scope === 'ASSIGNED' && factoryIds.length === 0
    ? [{ field: 'factoryIds', message: 'Vai trò chỉ thấy nhà máy được gán: phải có ít nhất một nhà máy' }]
    : [];
}

/** Đọc danh sách mã nhà máy từ body: mảng số nguyên dương, bỏ trùng; sai kiểu → null. */
export function parseFactoryIds(value: unknown): number[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((v) => Number.isInteger(v) && v > 0)) return null;
  return [...new Set(value as number[])];
}

/**
 * Người dùng sửa chính tài khoản của mình (FEATURE-01 "Admin tự khóa chính mình: từ chối"; A7 không tự đổi vai trò).
 * Trả thông báo lỗi nếu thay đổi bị cấm, null nếu được phép.
 */
export function selfChangeError(
  actorId: number,
  target: { userId: number; role: RoleCode },
  next: { role: RoleCode; isActive: boolean },
): string | null {
  if (actorId !== target.userId) return null;
  // Luôn còn ít nhất một ADMIN đang hoạt động: người đang sửa giữ nguyên vai trò và vẫn hoạt động.
  if (!next.isActive) return 'Không thể tự khóa tài khoản của chính mình';
  if (target.role === ADMIN_ROLE && next.role !== ADMIN_ROLE) return 'Không thể tự hạ quyền ADMIN của chính mình';
  if (next.role !== target.role) return 'Không thể tự đổi vai trò của chính mình';
  return null;
}

export const ADMIN_ONLY_MESSAGE = 'Chỉ tài khoản ADMIN được gán vai trò ADMIN hoặc thay đổi tài khoản ADMIN';

/**
 * A7 (chủ dự án chốt 13/10/2026): chỉ tài khoản vai trò ADMIN được gán vai trò ADMIN, hoặc sửa, khóa, gán nhà máy,
 * đặt lại mật khẩu, xóa tài khoản ADMIN — người có quyền user.* ở vai trò khác không tự nâng quyền được.
 * `targetRole` null khi tạo tài khoản mới; `nextRole` có khi gán vai trò.
 */
export function adminAccountError(actorRole: RoleCode, targetRole: RoleCode | null, nextRole?: RoleCode): string | null {
  if (actorRole === ADMIN_ROLE) return null;
  return targetRole === ADMIN_ROLE || nextRole === ADMIN_ROLE ? ADMIN_ONLY_MESSAGE : null;
}
