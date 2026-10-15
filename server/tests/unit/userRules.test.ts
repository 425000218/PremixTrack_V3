// Quy tắc tài khoản (TASK-021, TASK-039): kiểm dữ liệu nhập, phạm vi ASSIGNED (AC-01.05, AC-T39.03), sửa chính mình,
// chặn A7 (chỉ ADMIN đụng tới tài khoản, vai trò ADMIN). Quy tắc vai trò (roleRules): mẫu mã, trường, mã quyền lạ.
import { describe, expect, it } from 'vitest';
import { checkRoleCode, isSystemRole, parseRoleFields } from '../../src/modules/auth/domain/roleRules.js';
import {
  ADMIN_ONLY_MESSAGE,
  adminAccountError,
  checkFactoryScope,
  checkPassword,
  checkProfile,
  checkRole,
  checkUsername,
  parseFactoryIds,
  selfChangeError,
} from '../../src/modules/auth/domain/userRules.js';

describe('userRules', () => {
  it('username 3–50 ký tự không dấu', () => {
    expect(checkUsername('nm.01_a-b')).toEqual([]);
    for (const bad of ['ab', 'có-dấu', 'a b', 'x'.repeat(51)]) expect(checkUsername(bad)).toHaveLength(1);
  });

  it('mật khẩu tối thiểu 8 ký tự; không phải chuỗi → lỗi; field theo tham số', () => {
    expect(checkPassword('12345678')).toEqual([]);
    expect(checkPassword('1234567')).toEqual([expect.objectContaining({ field: 'password' })]);
    expect(checkPassword(undefined, 'newPassword')).toEqual([expect.objectContaining({ field: 'newPassword' })]);
  });

  it('họ tên bắt buộc; email tùy chọn nhưng phải có @', () => {
    expect(checkProfile('A', null)).toEqual([]);
    expect(checkProfile('', null)).toHaveLength(1);
    expect(checkProfile('A', 'khong-hop-le')).toHaveLength(1);
  });

  it('vai trò bắt buộc là chuỗi (có trong sys_Role do service kiểm)', () => {
    expect(checkRole('KHO_MIEN_NAM')).toEqual([]);
    expect(checkRole('')).toHaveLength(1);
    expect(checkRole(undefined)).toHaveLength(1);
  });

  it('phạm vi ASSIGNED phải có ≥ 1 nhà máy; ALL không cần (AC-01.05, AC-T39.03)', () => {
    expect(checkFactoryScope('ASSIGNED', [])).toHaveLength(1);
    expect(checkFactoryScope('ASSIGNED', [2])).toEqual([]);
    expect(checkFactoryScope('ALL', [])).toEqual([]);
  });

  it('parseFactoryIds: thiếu → [], bỏ trùng, sai kiểu → null', () => {
    expect(parseFactoryIds(undefined)).toEqual([]);
    expect(parseFactoryIds([2, 2, 1])).toEqual([2, 1]);
    for (const bad of ['1', [1.5], [0], [-1], ['1'], null]) expect(parseFactoryIds(bad)).toBeNull();
  });

  it('không tự khóa, không tự hạ quyền ADMIN, không tự đổi vai trò; sửa người khác hoặc chỉ đổi tên mình thì được', () => {
    const me = { userId: 1, role: 'ADMIN' };
    expect(selfChangeError(1, me, { role: 'ADMIN', isActive: false })).toMatch(/khóa/);
    expect(selfChangeError(1, me, { role: 'PLANNER', isActive: true })).toMatch(/hạ quyền/);
    expect(selfChangeError(1, me, { role: 'ADMIN', isActive: true })).toBeNull();
    expect(selfChangeError(1, { userId: 2, role: 'VIEWER' }, { role: 'PLANNER', isActive: false })).toBeNull();
    expect(selfChangeError(5, { userId: 5, role: 'NHAN_SU' }, { role: 'ADMIN', isActive: true })).toMatch(/đổi vai trò/);
    expect(selfChangeError(5, { userId: 5, role: 'NHAN_SU' }, { role: 'NHAN_SU', isActive: true })).toBeNull();
  });

  it('A7: người không phải ADMIN không gán vai trò ADMIN, không đụng tới tài khoản ADMIN', () => {
    expect(adminAccountError('ADMIN', 'ADMIN', 'PLANNER')).toBeNull();
    expect(adminAccountError('ADMIN', null, 'ADMIN')).toBeNull();
    expect(adminAccountError('NHAN_SU', null, 'ADMIN')).toBe(ADMIN_ONLY_MESSAGE);
    expect(adminAccountError('NHAN_SU', 'ADMIN')).toBe(ADMIN_ONLY_MESSAGE);
    expect(adminAccountError('NHAN_SU', 'VIEWER', 'ADMIN')).toBe(ADMIN_ONLY_MESSAGE);
    expect(adminAccountError('NHAN_SU', 'VIEWER', 'PLANNER')).toBeNull();
  });
});

describe('roleRules', () => {
  it('mã vai trò: chữ hoa, số, gạch dưới, bắt đầu bằng chữ, 2–30 ký tự (A2)', () => {
    for (const ok of ['QA', 'KHO_MIEN_NAM', 'R2', 'A'.repeat(30)]) expect(checkRoleCode(ok), ok).toEqual([]);
    for (const bad of ['A', 'qa', '2R', '_QA', 'QA-1', 'KHÓ', 'A'.repeat(31), 12, undefined]) expect(checkRoleCode(bad), String(bad)).toHaveLength(1);
  });

  it('parseRoleFields: hợp lệ → bỏ trùng, xếp theo danh mục; mô tả rỗng → null', () => {
    const { fields, details } = parseRoleFields({
      roleName: '  Kho  ',
      description: '  ',
      factoryScope: 'ASSIGNED',
      permissions: ['block.view', 'dashboard.view', 'block.view'],
    });
    expect(details).toEqual([]);
    expect(fields).toEqual({ roleName: 'Kho', description: null, factoryScope: 'ASSIGNED', permissions: ['dashboard.view', 'block.view'] });
  });

  it('parseRoleFields: thiếu tên, phạm vi sai, mã quyền lạ, quyền không phải mảng → lỗi từng trường (AC-T39.05)', () => {
    const r1 = parseRoleFields({ roleName: '', factoryScope: 'SOME', permissions: ['block.view', 'block.edit', 'x'] });
    expect(r1.fields).toBeNull();
    expect(r1.details.map((d) => d.field).sort()).toEqual(['factoryScope', 'permissions', 'roleName']);
    expect(r1.details.find((d) => d.field === 'permissions')?.message).toMatch(/block\.edit, x/);
    expect(parseRoleFields({ roleName: 'A', factoryScope: 'ALL', permissions: 'block.view' }).details).toHaveLength(1);
    expect(parseRoleFields({ roleName: 'A'.repeat(101), factoryScope: 'ALL', permissions: [] }).details).toHaveLength(1);
    expect(parseRoleFields({ roleName: 'A', description: 'x'.repeat(251), factoryScope: 'ALL', permissions: [] }).details).toHaveLength(1);
  });

  it('chỉ ADMIN là vai trò hệ thống', () => {
    expect(isSystemRole('ADMIN')).toBe(true);
    expect(isSystemRole('PLANNER')).toBe(false);
  });
});
