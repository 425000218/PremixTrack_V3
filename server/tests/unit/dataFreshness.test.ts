// Đáp án tính tay cho "dữ liệu cũ" (BR-48): hôm nay − ngày chốt mới nhất > StaleDataDays thì báo.
// Test thuần: không CSDL, không đồng hồ hệ thống ("hôm nay" là tham số, G9).
import { describe, expect, it } from 'vitest';
import type { AppClock } from '../../src/common/time/app-clock.js';
import { evaluateDataFreshness } from '../../src/modules/data-freshness/domain/dataFreshness.js';
import type { DataFreshnessRepository, FreshnessFacts } from '../../src/modules/data-freshness/ports.js';
import { GetDataFreshnessService } from '../../src/modules/data-freshness/services/get-data-freshness.service.js';

const evaluate = (today: string, latestSnapshotDate: string | null, staleDataDays = 2) =>
  evaluateDataFreshness({ today, latestSnapshotDate, staleDataDays });

describe('BR-48: so ngày chênh với StaleDataDays', () => {
  it.each([
    // [mô tả, hôm nay, ngày chốt, N, số ngày chênh, báo cũ]
    ['nạp trong ngày: chênh 0', '2026-10-25', '2026-10-25', 2, 0, false],
    ['chênh 1', '2026-10-25', '2026-10-24', 2, 1, false],
    ['chênh đúng N = 2: chưa báo (điều kiện là lớn hơn N)', '2026-10-25', '2026-10-23', 2, 2, false],
    ['chênh 3 > N = 2: báo cũ', '2026-10-25', '2026-10-22', 2, 3, true],
    ['Thứ 6 có file, Thứ 2 xem (Thứ 7, Chủ nhật không có file): chênh 3 → báo', '2026-10-26', '2026-10-23', 2, 3, true],
    ['Thứ 7 có file, Thứ 2 xem: chênh 2 → chưa báo', '2026-10-26', '2026-10-24', 2, 2, false],
    ['N = 1, chênh 1: chưa báo', '2026-10-25', '2026-10-24', 1, 1, false],
    ['N = 1, chênh 2: báo', '2026-10-25', '2026-10-23', 1, 2, true],
    ['N = 5, chênh 5: chưa báo', '2026-10-25', '2026-10-20', 5, 5, false],
    ['N = 5, chênh 6: báo', '2026-10-25', '2026-10-19', 5, 6, true],
  ] as const)('%s', (_name, today, snapshot, n, age, stale) => {
    expect(evaluate(today, snapshot, n)).toEqual({ hasData: true, ageDays: age, isStale: stale });
  });

  it('qua cuối tháng: 29/09 → 01/10/2026 là 2 ngày (tháng 9 có 30 ngày), 28/09 → 01/10 là 3 ngày', () => {
    expect(evaluate('2026-10-01', '2026-09-29')).toEqual({ hasData: true, ageDays: 2, isStale: false });
    expect(evaluate('2026-10-01', '2026-09-28')).toEqual({ hasData: true, ageDays: 3, isStale: true });
  });

  it('năm nhuận: 28/02/2028 → 01/03/2028 là 2 ngày (có 29/02)', () => {
    expect(evaluate('2028-03-01', '2028-02-28').ageDays).toBe(2);
  });

  it('qua cuối năm: 30/12/2026 → 02/01/2027 là 3 ngày → báo', () => {
    expect(evaluate('2027-01-02', '2026-12-30')).toEqual({ hasData: true, ageDays: 3, isStale: true });
  });

  it('ngày chốt ở tương lai (số âm): không báo cũ', () => {
    expect(evaluate('2026-10-25', '2026-10-27')).toEqual({ hasData: true, ageDays: -2, isStale: false });
  });

  it('chưa nạp lần nào: hasData = false, không báo cũ (màn hình có trạng thái trống riêng)', () => {
    expect(evaluate('2026-10-25', null)).toEqual({ hasData: false, ageDays: null, isStale: false });
  });
});

describe('GetDataFreshnessService: ghép hôm nay (đồng hồ) với dữ liệu thô', () => {
  const service = (facts: FreshnessFacts, today: string) => {
    const repository: DataFreshnessRepository = { load: async () => facts };
    return new GetDataFreshnessService(repository, { today: () => today } as unknown as AppClock);
  };

  it('trả hôm nay, ngày chốt, ngưỡng và kết luận', async () => {
    const view = await service({ imports: [], latestSnapshotDate: '2026-10-22', staleDataDays: 2 }, '2026-10-25').execute();
    expect(view).toEqual({
      imports: ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'].map((batchType) => ({ batchType, latestSnapshotDate: null, lastImportedAt: null })),
      today: '2026-10-25',
      latestSnapshotDate: '2026-10-22',
      staleDataDays: 2,
      hasData: true,
      ageDays: 3,
      isStale: true,
    });
  });

  it('chưa có ngày chốt: latestSnapshotDate null, không báo cũ', async () => {
    const view = await service({ imports: [], latestSnapshotDate: null, staleDataDays: 2 }, '2026-10-25').execute();
    expect(view).toMatchObject({ latestSnapshotDate: null, hasData: false, isStale: false });
  });
});
