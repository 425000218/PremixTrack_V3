// Domain needRules (F08b, US-SUP-10): kiểm body, làm tròn lượng thiếu, đổi trạng thái; và service (phạm vi nhà máy G5, thứ tự kiểm lỗi)
// với repository giả. Đáp án tính tay ghi cạnh từng ca.
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/common/errors.js';
import type { AuthUser } from '../../src/modules/auth/domain/AuthUser.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { canChangeNeedStatus, MAX_NEED_KG, parseAddBody, parseNeedStatusBody, shortageKgToWhole } from '../../src/modules/purchase-request/domain/needRules.js';
import { ChangeNeedStatusService } from '../../src/modules/purchase-request/services/change-need-status.service.js';
import { ListPurchaseNeedsService } from '../../src/modules/purchase-request/services/list-purchase-needs.service.js';
import { FakePurchaseNeedRepository } from '../support/purchaseNeedFakes.js';

describe('shortageKgToWhole: làm tròn LÊN kg nguyên, gom 6 chữ số (cột DECIMAL(18,0))', () => {
  it.each([
    [2810, 2810], // số nguyên giữ nguyên
    [2810.4, 2811], // lẻ → lên: 2810,4 → 2811
    [0.000001, 1], // mọi số thiếu dương đều ≥ 1 kg
    [100.0000001, 100], // sai số dưới 1e-6 bị gom về 100,000000 → 100, không thành 101
    [12345.6, 12346],
    [999_999_999.4, MAX_NEED_KG], // chặn trần
    [5_000_000_000, MAX_NEED_KG],
  ])('%s kg → %s kg', (kg, expected) => {
    expect(shortageKgToWhole(kg)).toBe(expected);
  });

  it.each([[0], [-5], [0.0000001], [Number.NaN]])('%s → null (không thiếu)', (kg) => {
    expect(shortageKgToWhole(kg)).toBeNull();
  });
});

describe('parseAddBody (Q-027 a: chỉ cặp)', () => {
  it('đúng → cặp', () => {
    expect(parseAddBody({ factoryId: 3, materialId: 8 })).toEqual({ factoryId: 3, materialId: 8 });
  });
  it.each([
    [{ factoryId: 3 }, ['materialId']],
    [{ materialId: 8 }, ['factoryId']],
    [{ factoryId: '3', materialId: 8 }, ['factoryId']],
    [{ factoryId: 1.5, materialId: 8 }, ['factoryId']],
    [{ factoryId: 0, materialId: -1 }, ['factoryId', 'materialId']],
    [{ factoryId: 3, materialId: 8, shortageKg: 10 }, ['shortageKg']],
  ])('%j → lỗi ở %j', (body, fields) => {
    const r = parseAddBody(body as Record<string, unknown>);
    expect('errors' in r && r.errors.map((e) => e.field)).toEqual(fields);
  });
});

describe('parseNeedStatusBody và canChangeNeedStatus (AC-SUP-10.3)', () => {
  it('CONVERTED, DROPPED hợp lệ', () => {
    expect(parseNeedStatusBody({ status: 'CONVERTED' })).toEqual({ status: 'CONVERTED' });
    expect(parseNeedStatusBody({ status: 'DROPPED' })).toEqual({ status: 'DROPPED' });
  });
  it.each([[{ status: 'WAITING' }], [{ status: 'x' }], [{}], [{ status: 'DROPPED', poNumber: 'PO-1' }]])('%j → lỗi', (body) => {
    expect('errors' in parseNeedStatusBody(body as Record<string, unknown>)).toBe(true);
  });
  it('chỉ WAITING đổi được; CONVERTED, DROPPED là trạng thái cuối', () => {
    expect(canChangeNeedStatus('WAITING')).toBe(true);
    expect(canChangeNeedStatus('CONVERTED')).toBe(false);
    expect(canChangeNeedStatus('DROPPED')).toBe(false);
  });
});

describe('service danh sách cần mua: phạm vi nhà máy (G5) và thứ tự kiểm lỗi', () => {
  const pairA = { factoryId: 1, factoryCode: 'A', materialId: 10, materialCode: 'M10', materialName: 'NL 10' };
  const pairB = { factoryId: 2, factoryCode: 'B', materialId: 10, materialCode: 'M10', materialName: 'NL 10' };
  const assigned = (userId: number) => (userId === 7 ? [2] : []);
  const mk = () => {
    const repo = new FakePurchaseNeedRepository([pairA, pairB], assigned);
    repo.seed(pairA, { shortageKg: 100 });
    repo.seed(pairB, { shortageKg: 200 });
    return repo;
  };
  const assignedUser: AuthUser = { userId: 7, username: 'nm2', role: 'X', factoryScope: 'ASSIGNED', factoryIds: [2], permissions: [] } as unknown as AuthUser;
  const allUser: AuthUser = { userId: 8, username: 'ke-hoach', role: 'PLANNER', factoryScope: 'ALL', factoryIds: [], permissions: [] } as unknown as AuthUser;
  const page = { page: 1, pageSize: 'all', limit: null, offset: 0, order: 'asc', search: undefined, sort: undefined } as never;

  it('ASSIGNED chỉ thấy nhà máy được gán; lọc nhà máy ngoài phạm vi → 403', async () => {
    const svc = new ListPurchaseNeedsService(mk());
    const r = await svc.execute({ user: assignedUser, page });
    expect(r.items.map((n) => n.factoryCode)).toEqual(['B']);
    await expect(svc.execute({ user: assignedUser, page, factoryId: 1 })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await svc.execute({ user: allUser, page })).items).toHaveLength(2);
  });

  it('đổi trạng thái: sai trạng thái đích → 400 trước; không có → 404; ngoài phạm vi → 403; cuối → 409', async () => {
    const repo = mk();
    const svc = new ChangeNeedStatusService(repo);
    const session = (u: AuthUser) => ({ ...u, fullName: 'x', email: null, roleName: 'x', isActive: true }) as unknown as SessionUser;
    await expect(svc.execute({ user: session(allUser), ipAddress: null, needId: 1, body: { status: 'WAITING' } })).rejects.toBeInstanceOf(ValidationError);
    await expect(svc.execute({ user: session(allUser), ipAddress: null, needId: 99, body: { status: 'DROPPED' } })).rejects.toBeInstanceOf(NotFoundError);
    await expect(svc.execute({ user: session(assignedUser), ipAddress: null, needId: 1, body: { status: 'DROPPED' } })).rejects.toBeInstanceOf(ForbiddenError);
    expect((await svc.execute({ user: session(allUser), ipAddress: '10.0.0.1', needId: 1, body: { status: 'DROPPED' } })).needStatus).toBe('DROPPED');
    await expect(svc.execute({ user: session(allUser), ipAddress: null, needId: 1, body: { status: 'CONVERTED' } })).rejects.toBeInstanceOf(ConflictError);
  });
});
