// Domain BR-59 (Q-052 B): chống leo thang đặc quyền. Hàm thuần, đáp án tính tay.
import { describe, expect, it } from 'vitest';
import { escalationDetails, excessPermissions } from '../../src/modules/auth/domain/escalation.js';
import { ADMIN_PERMISSIONS, PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { SEED_ROLE_CODES, seedPermissions } from '../fixtures/seedRoles.js';

describe('AC-ADM-04.8: excessPermissions (quyền gán ⊆ quyền người thao tác)', () => {
  it('đáp án tính tay: có {a, b, c}, gán {b, d, a, e} → vượt {d, e} theo thứ tự gán', () => {
    expect(excessPermissions(['a', 'b', 'c'], ['b', 'd', 'a', 'e'])).toEqual(['d', 'e']);
  });

  it('gán tập con (kể cả bằng đúng tập của mình, hoặc rỗng) → không vượt', () => {
    expect(excessPermissions(['a', 'b'], ['a'])).toEqual([]);
    expect(excessPermissions(['a', 'b'], ['b', 'a'])).toEqual([]);
    expect(excessPermissions(['a', 'b'], [])).toEqual([]);
  });

  it('người không có quyền nào chỉ gán được tập rỗng; mã vượt bỏ trùng', () => {
    expect(excessPermissions([], ['x', 'x', 'y'])).toEqual(['x', 'y']);
  });

  it('ADMIN (đủ 31 mã, BR-58) không bao giờ vượt, kể cả khi gán toàn bộ danh mục', () => {
    expect(PERMISSIONS).toHaveLength(31);
    expect(excessPermissions(ADMIN_PERMISSIONS, PERMISSIONS)).toEqual([]);
  });

  it('PLANNER (20 quyền khởi tạo) thêm role.manage: gán trong 20 quyền + role.manage được; gán thêm user.update → vượt đúng 1 mã', () => {
    const planner = [...seedPermissions('PLANNER'), 'role.manage'];
    expect(seedPermissions('PLANNER')).toHaveLength(20);
    expect(excessPermissions(planner, seedPermissions('VIEWER'))).toEqual([]);
    expect(excessPermissions(planner, ['position.view', 'role.manage'])).toEqual([]);
    expect(excessPermissions(planner, ['position.view', 'user.update'])).toEqual(['user.update']);
    // ADMIN có 31 mã, PLANNER + role.manage có 21 → 10 mã còn lại là phần vượt khi PLANNER định gán toàn bộ.
    expect(excessPermissions(planner, PERMISSIONS)).toHaveLength(31 - 21);
  });

  it('SEED_ROLE_CODES: mỗi vai trò khởi tạo đều ⊆ ADMIN', () => {
    for (const code of SEED_ROLE_CODES) expect(excessPermissions(ADMIN_PERMISSIONS, seedPermissions(code))).toEqual([]);
  });
});

describe('AC-ADM-04.8: escalationDetails', () => {
  it('mỗi mã vượt một dòng ở trường permissions, chỉ nêu mã', () => {
    expect(escalationDetails(['user.update', 'role.manage'])).toEqual([
      { field: 'permissions', message: 'Bạn không có quyền user.update' },
      { field: 'permissions', message: 'Bạn không có quyền role.manage' },
    ]);
    expect(escalationDetails([])).toEqual([]);
  });
});
