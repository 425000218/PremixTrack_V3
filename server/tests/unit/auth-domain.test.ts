// Phạm vi nhà máy theo vai trò (TASK-039 A3): ALL thấy mọi nhà máy; ASSIGNED chỉ thấy nhà máy được gán.
import { describe, expect, it } from 'vitest';
import { canAccessFactory, factoryScope, isFactoryScope, type AuthUser, type FactoryScope } from '../../src/modules/auth/domain/AuthUser.js';

const user = (scope: FactoryScope, factoryIds: number[] = [], role = 'X'): AuthUser => ({
  userId: 1,
  username: 'u',
  role,
  factoryScope: scope,
  factoryIds,
  permissions: [],
});

describe('canAccessFactory', () => {
  it('phạm vi ALL thấy mọi nhà máy, kể cả khi có nhà máy gán', () => {
    expect(canAccessFactory(user('ALL'), 99)).toBe(true);
    expect(canAccessFactory(user('ALL', [1]), 99)).toBe(true);
  });

  it('phạm vi ASSIGNED chỉ thấy nhà máy được gán, không phụ thuộc mã vai trò', () => {
    expect(canAccessFactory(user('ASSIGNED', [1, 2]), 2)).toBe(true);
    expect(canAccessFactory(user('ASSIGNED', [1, 2]), 3)).toBe(false);
    expect(canAccessFactory(user('ASSIGNED'), 1)).toBe(false);
    expect(canAccessFactory(user('ASSIGNED', [5], 'KHO_MIEN_NAM'), 5)).toBe(true);
  });
});

describe('factoryScope', () => {
  it('ASSIGNED → nhà máy được gán; ALL → null (mọi nhà máy)', () => {
    expect(factoryScope(user('ASSIGNED', [2, 5]))).toEqual([2, 5]);
    expect(factoryScope(user('ALL', [2]))).toBeNull();
  });
});

describe('isFactoryScope', () => {
  it('chỉ nhận ALL, ASSIGNED', () => {
    expect(isFactoryScope('ALL')).toBe(true);
    expect(isFactoryScope('ASSIGNED')).toBe(true);
    expect(isFactoryScope('all')).toBe(false);
    expect(isFactoryScope(undefined)).toBe(false);
  });
});
