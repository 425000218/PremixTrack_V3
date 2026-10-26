// Test service F06 Tồn bị khóa với repository giả (không HTTP, không CSDL): thứ tự kiểm, phạm vi nhà máy (G5), chuẩn hóa dữ liệu,
// đáp án BR-28a và ghi nhật ký. Luồng HTTP đầy đủ ở tests/e2e/blocks.e2e.test.ts.
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../../src/common/errors.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import { toAuthUser, type SessionUser } from '../../src/modules/auth/ports.js';
import { exceedsStock } from '../../src/modules/blocks/domain/blockRules.js';
import { CreateBlockService } from '../../src/modules/blocks/services/create-block.service.js';
import { ListBlocksService } from '../../src/modules/blocks/services/list-blocks.service.js';
import { ReleaseBlockService } from '../../src/modules/blocks/services/release-block.service.js';
import { fakeUser } from '../support/authFakes.js';
import { FakeBlockRepository, type FakeBlockPair } from '../support/blockFakes.js';

const C = '2026-10-23';
const pair = (factoryId: number, code: string, sohKg: number | null): FakeBlockPair => ({
  factoryId,
  factoryCode: code,
  materialId: 100 + factoryId,
  materialCode: `M${factoryId}`,
  materialName: `Nguyên liệu ${code}`,
  sohKg,
});
const PAIRS = [pair(1, 'DN', 184_800), pair(2, 'BD', 5_000), pair(3, 'VL2', null)];

const planner: SessionUser = fakeUser(3, 'plan', 'PLANNER', 'x').user;
const factory: SessionUser = fakeUser(4, 'fac', 'FACTORY', 'x', [2]).user;
const viewer: SessionUser = fakeUser(5, 'view', 'VIEWER', 'x').user;

function setup() {
  const repo = new FakeBlockRepository(PAIRS, C, (id) => (id === factory.userId ? [2] : []));
  return {
    repo,
    create: new CreateBlockService(repo),
    release: new ReleaseBlockService(repo),
    list: new ListBlocksService(repo),
  };
}
const input = (user: SessionUser, p: FakeBlockPair, blockedKg: number, extra: Record<string, unknown> = {}) => ({
  user,
  ipAddress: '10.0.0.1',
  factoryId: p.factoryId,
  materialId: p.materialId,
  blockedKg,
  reason: '  Chờ kiểm nghiệm  ',
  startDate: C,
  ...extra,
});

describe('AC-LOC-02.3: đáp án BR-28a (domain)', () => {
  it('tồn 184,8 tấn, đã khóa 66 + 33 tấn, khóa thêm 100 tấn → từ chối, tối đa còn khóa được 85,8 tấn', () => {
    const stock = { snapshotDate: C, sohKg: 184_800, activeBlockedKg: 66_000 + 33_000 };
    expect(exceedsStock(stock, 100_000)).toEqual({ maxKg: 85_800 });
    expect(exceedsStock(stock, 85_800)).toBeNull();
    expect(exceedsStock(stock, 85_801)).toEqual({ maxKg: 85_800 });
  });
});

describe('CreateBlockService', () => {
  it('AC-LOC-02.1: khóa 1.000 kg → lưu lệnh ACTIVE, lý do được cắt khoảng trắng, nhật ký ghi người thao tác và IP', async () => {
    const { create, repo } = setup();
    const block = await create.execute(input(planner, PAIRS[1], 1_000));
    expect(block).toMatchObject({ blockedKg: 1000, status: 'ACTIVE', endDate: null, reason: 'Chờ kiểm nghiệm', startDate: C, createdByName: 'plan' });
    expect(repo.audit).toHaveLength(1);
    expect(repo.audit[0]).toMatchObject({ action: 'block.create', userId: 3, username: 'plan', ipAddress: '10.0.0.1', result: 'SUCCESS' });
  });

  it('AC-LOC-02.3: vượt SOH → 400 kèm số kg tối đa (từ SP), không tạo lệnh; hai lệnh nối tiếp không vượt SOH', async () => {
    const { create, repo } = setup();
    await create.execute(input(planner, PAIRS[1], 3_000));
    await expect(create.execute(input(planner, PAIRS[1], 2_001))).rejects.toMatchObject({ number: 50400, message: expect.stringContaining('2000') });
    expect(repo.blocks).toHaveLength(1);
    await create.execute(input(planner, PAIRS[1], 2_000));
    expect(repo.blocks.reduce((t, b) => t + b.blockedKg, 0)).toBe(5_000);
  });

  it('AC-LOC-02.3: chưa có SOH → không khóa', async () => {
    const { create, repo } = setup();
    await expect(create.execute(input(planner, PAIRS[2], 10))).rejects.toMatchObject({ number: 50400, message: expect.stringContaining('Chưa có số tồn') });
    expect(repo.blocks).toHaveLength(0);
  });

  it('AC-LOC-02.3: dữ liệu sai → ValidationError theo trường, repository không bị gọi', async () => {
    const { create, repo } = setup();
    const error = await create.execute(input(planner, PAIRS[1], 0)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).details.map((d) => d.field)).toContain('blockedKg');
    await expect(create.execute(input(planner, PAIRS[1], 10, { startDate: '2026-02-30' }))).rejects.toBeInstanceOf(ValidationError);
    expect(repo.createCalls).toBe(0);
  });

  it('AC-LOC-02.5: nhà máy ngoài phạm vi → 403, repository không bị gọi; nhà máy được gán thì khóa được', async () => {
    const { create, repo } = setup();
    await expect(create.execute(input(factory, PAIRS[0], 10))).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.createCalls).toBe(0);
    await expect(create.execute(input(factory, PAIRS[1], 10))).resolves.toMatchObject({ factoryCode: 'BD' });
  });
});

describe('ReleaseBlockService', () => {
  const start = async () => {
    const ctx = setup();
    const block = await ctx.create.execute(input(planner, PAIRS[1], 1_000));
    return { ...ctx, id: block.blockId };
  };
  const release = (user: SessionUser, blockId: number, endDate: string | undefined, note?: string) => ({ user, ipAddress: null, blockId, endDate, note });

  it('AC-LOC-02.2: ngày kết thúc = ngày bắt đầu được phép; ghi người mở, thời điểm; ghi chú vào nhật ký, không vào dữ liệu lệnh', async () => {
    const { release: service, id, repo } = await start();
    const done = await service.execute(release(planner, id, C, '  Kiểm định đạt  '));
    expect(done).toMatchObject({ status: 'RELEASED', endDate: C, releasedByName: 'plan' });
    expect(done.releasedAt).toEqual(expect.any(String));
    expect(JSON.parse(repo.audit.at(-1)!.detail!).new.releaseNote).toBe('Kiểm định đạt');
  });

  it('AC-LOC-02.2: thiếu ngày → 400; ngày trước ngày bắt đầu → 400; lệnh vẫn đang khóa', async () => {
    const { release: service, id, repo } = await start();
    await expect(service.execute(release(planner, id, undefined))).rejects.toBeInstanceOf(ValidationError);
    await expect(service.execute(release(planner, id, '2026-10-22'))).rejects.toBeInstanceOf(ValidationError);
    expect(repo.blocks[0].endDate).toBeNull();
  });

  it('AC-LOC-02.4: mở lần hai → 409 (báo đã mở trước lỗi ngày); không có lệnh → 404', async () => {
    const { release: service, id } = await start();
    await service.execute(release(planner, id, C));
    await expect(service.execute(release(planner, id, C))).rejects.toBeInstanceOf(ConflictError);
    await expect(service.execute(release(planner, id, '2000-01-01'))).rejects.toBeInstanceOf(ConflictError);
    await expect(service.execute(release(planner, 999, C))).rejects.toBeInstanceOf(NotFoundError);
  });

  it('AC-LOC-02.5: FACTORY mở lệnh của nhà máy khác → 403 và lệnh vẫn đang khóa', async () => {
    const { release: service, create, repo } = setup();
    const other = await create.execute(input(planner, PAIRS[0], 100));
    await expect(service.execute(release(factory, other.blockId, C))).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.blocks[0].endDate).toBeNull();
  });
});

describe('ListBlocksService', () => {
  it('AC-VIE-03.1: VIEWER (phạm vi ALL) thấy mọi nhà máy; mặc định lệnh bắt đầu mới nhất trước; trạng thái suy ra từ EndDate', async () => {
    const { list, repo } = setup();
    repo.seed(PAIRS[0], 100, '2026-10-01');
    repo.seed(PAIRS[1], 200, '2026-10-10', '2026-10-12');
    const res = await list.execute({ user: toAuthUser(viewer), page: toPageRequest({ pageSize: 'all' }) });
    expect(res.items.map((b) => [b.factoryCode, b.status])).toEqual([['BD', 'RELEASED'], ['DN', 'ACTIVE']]);
    expect(res.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 2, totalPages: 1 });
  });

  it('AC-LOC-02.5: FACTORY chỉ thấy nhà máy được gán; lọc nhà máy khác → 403', async () => {
    const { list, repo } = setup();
    repo.seed(PAIRS[0], 100, '2026-10-01');
    repo.seed(PAIRS[1], 200, '2026-10-10');
    const res = await list.execute({ user: toAuthUser(factory), page: toPageRequest({ pageSize: 'all' }) });
    expect(res.items.map((b) => b.factoryCode)).toEqual(['BD']);
    await expect(list.execute({ user: toAuthUser(factory), page: toPageRequest(), factoryId: 1 })).rejects.toBeInstanceOf(ForbiddenError);
  });
});
