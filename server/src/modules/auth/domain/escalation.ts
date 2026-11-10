// Chống leo thang đặc quyền (BR-59, Q-052 phương án B): người thao tác chỉ cấp hoặc gán quyền mà chính họ đang có.
// Hàm thuần: nhận hai tập mã quyền, trả các mã vượt; service gọi rồi ném ForbiddenError.
import type { ErrorDetail } from '../../../common/errors.js';

/** Mã quyền trong `granted` mà người thao tác không có, giữ thứ tự của `granted`, bỏ trùng. Rỗng = hợp lệ. */
export function excessPermissions(actorPermissions: readonly string[], granted: readonly string[]): string[] {
  const own = new Set(actorPermissions);
  return [...new Set(granted)].filter((code) => !own.has(code));
}

export const ESCALATION_MESSAGE = 'Không được cấp hoặc gán quyền mà bạn không có';

/** Chi tiết lỗi 403: mỗi mã vượt một dòng ở trường `permissions` (không lộ gì ngoài mã quyền). */
export function escalationDetails(excess: readonly string[]): ErrorDetail[] {
  return excess.map((code) => ({ field: 'permissions', message: `Bạn không có quyền ${code}` }));
}
