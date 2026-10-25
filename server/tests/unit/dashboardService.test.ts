// Service Bảng điều khiển (F05): trạng thái trống, tồn bị khóa lấy từ dòng vị thế đã tính, không gọi SQL khi test (repository giả).
import { describe, expect, it } from 'vitest';
import type { AppClock } from '../../src/common/time/app-clock.js';
import { NotFoundError } from '../../src/common/errors.js';
import type { AuthUser } from '../../src/modules/auth/domain/AuthUser.js';
import type { DashboardRepository } from '../../src/modules/dashboard/ports.js';
import { GetDashboardSummaryService } from '../../src/modules/dashboard/services/get-dashboard-summary.service.js';
import { LoadPositionRowsService } from '../../src/modules/position/services/load-position-rows.service.js';
import { FAKE_C, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';

const admin: AuthUser = {
  userId: 1,
  username: 'admin',
  role: 'ADMIN',
  permissions: ['dashboard.view', 'position.view'],
  factoryScope: 'ALL',
  factoryIds: [],
} as unknown as AuthUser;

const emptyDashboardRepo: DashboardRepository = { latestImports: async () => [] };
const clock = { today: () => FAKE_C } as unknown as AppClock;

const serviceOf = (positions: FakePositionRepository) =>
  new GetDashboardSummaryService(new LoadPositionRowsService(positions, clock), emptyDashboardRepo);

describe('GetDashboardSummaryService', () => {
  it('AC-VIE-01.1: chưa nạp ngày chốt nào → trạng thái trống (hasData = false), không lỗi, 6 loại file đều null', async () => {
    const d = await serviceOf(new FakePositionRepository([], [])).execute({ user: admin });
    expect(d.hasData).toBe(false);
    expect(d.snapshotDate).toBeNull();
    expect(d.summary.total).toBe(0);
    expect(d.matrix).toEqual({ factories: [], materials: [], cells: [] });
    expect(d.latestImports).toHaveLength(6);
    expect(d.latestImports.every((l) => l.latestSnapshotDate === null && l.lastImportedAt === null)).toBe(true);
  });

  it('AC-VIE-01.1: chưa nạp mà chỉ định ngày → 404 (không phải trạng thái trống)', async () => {
    await expect(serviceOf(new FakePositionRepository([], [])).execute({ user: admin, snapshotDate: '2026-10-05' })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('AC-VIE-01.2: tồn bị khóa cộng từ lệnh khóa của cặp: 2 cặp, 100 + 250,5 = 350,5 kg', async () => {
    const pairs = fixturePairs();
    const withBlock = (i: number, kg: number) => {
      pairs[i] = { ...pairs[i], blocks: [{ blockId: 1 + i, blockedKg: kg, reason: 'Chờ kiểm nghiệm', startDate: '2026-10-01', endDate: null }] };
    };
    withBlock(0, 100);
    withBlock(4, 250.5);
    const d = await serviceOf(new FakePositionRepository(undefined, pairs)).execute({ user: admin });
    expect(d.summary.blocked).toEqual({ pairs: 2, kg: 350.5 });
    expect(d.summary.total).toBe(10);
  });

  it('AC-VIE-01.3: lọc Category + Nhóm giống bảng vị thế: chỉ các cặp khớp được đếm và có ô', async () => {
    const d = await serviceOf(new FakePositionRepository()).execute({ user: admin, category: 'vitamin', materialGroup: 'Premix' });
    // Fixture ảo: Category Vitamin ở cặp chỉ số chẵn, Nhóm Premix ở chỉ số < 8 → chỉ số 0, 2, 4, 6.
    expect(d.summary.total).toBe(4);
    expect(d.matrix.cells).toHaveLength(4);
    expect(d.matrix.materials.every((m) => m.category === 'Vitamin' && m.materialGroup === 'Premix')).toBe(true);
  });
});
