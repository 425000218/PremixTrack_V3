// Domain F01c: quy tắc vai trò (A1, A2, A4) và danh mục quyền cho màn hình Phân quyền. Hàm thuần, không CSDL.
import { describe, expect, it } from 'vitest';
import { permissionCatalog, PERMISSION_LABELS } from '../../src/modules/auth/domain/permissionCatalog.js';
import { ADMIN_PERMISSIONS, PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { checkRoleCode, isSystemRole, parseRoleFields } from '../../src/modules/auth/domain/roleRules.js';

describe('AC-ADM-04.3: mã vai trò (A2)', () => {
  it.each(['AB', 'PLANNER_PHU', 'A1', 'A'.padEnd(30, 'B')])('%s hợp lệ', (code) => {
    expect(checkRoleCode(code)).toEqual([]);
  });

  it.each(['', 'A', 'abc', '1AB', '_AB', 'AB-CD', 'AB CD', 'ÀB', 'A'.padEnd(31, 'B'), null, 5])('%s sai mẫu → lỗi ở roleCode', (code) => {
    expect(checkRoleCode(code).map((d) => d.field)).toEqual(['roleCode']);
  });
});

describe('AC-ADM-04.3: trường vai trò và mã quyền (A1)', () => {
  const ok = { roleName: ' Tên vai trò ', description: ' mô tả ', factoryScope: 'ALL', permissions: ['position.view', 'dashboard.view', 'position.view'] };

  it('cắt khoảng trắng, bỏ quyền trùng, xếp theo thứ tự danh mục', () => {
    const { fields, details } = parseRoleFields(ok);
    expect(details).toEqual([]);
    expect(fields).toEqual({ roleName: 'Tên vai trò', description: 'mô tả', factoryScope: 'ALL', permissions: ['dashboard.view', 'position.view'] });
  });

  it('mô tả rỗng hoặc thiếu → null', () => {
    expect(parseRoleFields({ ...ok, description: '  ' }).fields?.description).toBeNull();
    expect(parseRoleFields({ ...ok, description: undefined }).fields?.description).toBeNull();
  });

  it('mã quyền lạ → lỗi ở permissions, nêu tên mã', () => {
    const { fields, details } = parseRoleFields({ ...ok, permissions: ['position.view', 'user.hack'] });
    expect(fields).toBeNull();
    expect(details).toEqual([{ field: 'permissions', message: expect.stringContaining('user.hack') }]);
  });

  it.each([
    ['tên rỗng', { roleName: '' }, 'roleName'],
    ['tên quá 100', { roleName: 'x'.repeat(101) }, 'roleName'],
    ['mô tả quá 250', { description: 'x'.repeat(251) }, 'description'],
    ['phạm vi lạ', { factoryScope: 'ANY' }, 'factoryScope'],
    ['quyền không phải mảng', { permissions: 'position.view' }, 'permissions'],
  ])('%s → lỗi ở %s', (_n, patch, field) => {
    expect(parseRoleFields({ ...ok, ...patch }).details.map((d) => d.field)).toEqual([field]);
  });

  it('chỉ ADMIN là vai trò hệ thống (A4)', () => {
    expect(isSystemRole('ADMIN')).toBe(true);
    expect(isSystemRole('PLANNER')).toBe(false);
  });
});

describe('danh mục quyền cho ma trận (A1, A4)', () => {
  const catalog = permissionCatalog();

  it('đủ mọi mã trong PERMISSIONS, mỗi mã có nhãn và nhóm hiển thị', () => {
    expect(catalog.permissions.map((p) => p.code)).toEqual([...PERMISSIONS]);
    expect(Object.keys(PERMISSION_LABELS).sort()).toEqual([...PERMISSIONS].sort());
    const groups = new Set(catalog.groups.map((g) => g.group));
    expect(catalog.permissions.every((p) => p.label && groups.has(p.group))).toBe(true);
  });

  it('adminFixed: ADMIN cố định = toàn bộ danh mục (BR-58)', () => {
    expect(catalog.permissions.filter((p) => p.adminFixed).map((p) => p.code)).toEqual(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p)));
    expect(catalog.permissions.filter((p) => p.adminFixed)).toHaveLength(36);
  });

  it('Detail đổi quyền (BR-53) của vai trò có đủ mọi mã vẫn ≤ 1000 ký tự', () => {
    const detail = JSON.stringify({ added: [...PERMISSIONS], removed: [] });
    expect(detail.length).toBeLessThanOrEqual(1000);
  });
});
