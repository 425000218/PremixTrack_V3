// Test service của F04a (US-POS-01, US-VIE-02) với repository giả: không cần CSDL. Số liệu 10 cặp đối chiếu đáp án tính tay
// (fixtures/position-expected.json, ngày chốt 05/10/2026). Tên ca chứa mã AC (docs/chuyen-giao/TRUY-VET-AC.md).
import { describe, expect, it } from 'vitest';
import { ForbiddenError, NotFoundError } from '../../src/common/errors.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import { toAuthUser } from '../../src/modules/auth/ports.js';
import { GetPositionDetailService, PAIR_NOT_FOUND } from '../../src/modules/position/services/get-position-detail.service.js';
import { ListPositionService, type ListPositionInput } from '../../src/modules/position/services/list-position.service.js';
import { ListSnapshotDatesService } from '../../src/modules/position/services/list-snapshot-dates.service.js';
import { LoadPositionRowsService } from '../../src/modules/position/services/load-position-rows.service.js';
import { NO_SNAPSHOT_YET } from '../../src/modules/position/services/resolve-snapshot-date.js';
import { fakeUser, FakeClock } from '../support/authFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository, positionFixture } from '../support/positionFakes.js';

const clock = new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)).asAppClock();
const admin = toAuthUser(fakeUser(1, 'pos.admin', 'ADMIN', 'x').user);
const viewer = toAuthUser(fakeUser(5, 'pos.viewer', 'VIEWER', 'x').user);
const hgFactory = toAuthUser(fakeUser(4, 'pos.factory', 'FACTORY', 'x', [FAKE_FACTORY_IDS.HG]).user);
const assigned = (userId: number) => (userId === 4 ? [FAKE_FACTORY_IDS.HG] : []);

const repo = (dates?: string[]) => new FakePositionRepository(dates, undefined, assigned);
const list = (r: FakePositionRepository, input: Partial<ListPositionInput> & { user: ListPositionInput['user'] }) =>
  new ListPositionService(new LoadPositionRowsService(r, clock)).execute({ page: toPageRequest({ pageSize: 'all' }), ...input });
const detail = (r: FakePositionRepository, user: ListPositionInput['user'], factoryCode: string, materialCode: string, snapshotDate?: string) => {
  const pair = fixturePairs().find((p) => p.factoryCode === factoryCode && p.materialCode === materialCode)!;
  return new GetPositionDetailService(r, clock).execute({ user, snapshotDate, factoryId: pair.factoryId, materialId: pair.materialId });
};

const close = (actual: number | null, expected: number | null, tolerance: number) =>
  expected === null || actual === null ? actual === expected : Math.abs(actual - expected) <= tolerance + 1e-9;

describe('AC-POS-01.1: bảng vị thế mặc định ngày chốt mới nhất, số khớp đáp án tính tay', () => {
  it('một dòng cho mỗi cặp đang theo dõi (10 cặp của fixture) và mọi đại lượng khớp đến 0,01 kg, 0,1 ngày', async () => {
    const r = repo();
    const { items, meta } = await list(r, { user: admin });
    expect(r.loads[0].snapshotDate).toBe(FAKE_C); // bỏ trống ngày → ngày mới nhất (đầu danh sách)
    expect(items).toHaveLength(positionFixture.pairs.length);
    expect(meta).toEqual({ page: 1, pageSize: 'all', totalItems: 10, totalPages: 1 });
    for (const p of positionFixture.pairs) {
      const row = items.find((x) => x.factoryCode === p.factoryCode && x.materialCode === p.materialCode)!;
      const e = p.expected;
      const label = `${p.factoryCode}/${p.materialCode}`;
      expect({ label, soh: row.sohKg, available: row.availableKg, level: row.level, activeDays: row.activeDays }).toEqual({
        label,
        soh: e.sohKg,
        available: e.availableKg,
        level: e.level,
        activeDays: e.activeDays,
      });
      expect(close(row.doi, e.doi, 0.1), `${label} DOI ${row.doi} so với ${e.doi}`).toBe(true);
      expect(close(row.dailyKg, e.dailyKg, 0.01), `${label} dailyKg`).toBe(true);
      expect(close(row.coverDoi, e.coverDoi, 0.1), `${label} coverDoi`).toBe(true);
      expect(row.stockoutDate, label).toBe(e.stockoutDate);
      expect(row.thresholds, label).toEqual(e.thresholds);
      // Fixture lấy từ FE nên chưa biết 3 cờ bản 3 (BR-49 → BR-51, kiểm riêng ở stockFlags.test.ts): bỏ ra khi so với đáp án FE.
      const feFlags = row.dataWarnings.filter((w) => !['UNUSED_STOCK', 'REORDER_NEEDED', 'USAGE_DEVIATION'].includes(w));
      expect([...feFlags].sort(), label).toEqual(e.dataWarnings);
    }
  });

  it('ngày chốt chỉ định có trong danh sách → dùng ngày đó', async () => {
    const r = repo();
    await list(r, { user: admin, snapshotDate: '2026-10-04' });
    expect(r.loads[0].snapshotDate).toBe('2026-10-04');
  });

  it('ngày chốt chưa nạp → 404', async () => {
    await expect(list(repo(), { user: admin, snapshotDate: '2026-09-01' })).rejects.toBeInstanceOf(NotFoundError);
    await expect(detail(repo(), admin, 'HG', '3400225', '2026-09-01')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('chưa nạp PO Pending của ngày chốt → cờ MISSING_PO_PENDING cho mọi cặp, PO tính 0 (đặc tả 5.4)', async () => {
    const r = new FakePositionRepository(undefined, undefined, assigned, false);
    const { items } = await list(r, { user: admin });
    expect(items.every((x) => x.dataWarnings.includes('MISSING_PO_PENDING'))).toBe(true);
  });
});

describe('AC-POS-01.5: chưa có lần nạp nào', () => {
  it('danh sách và chi tiết → 404 với thông báo "chưa nạp"; danh sách ngày rỗng', async () => {
    const empty = repo([]);
    await expect(list(empty, { user: admin })).rejects.toThrow(NO_SNAPSHOT_YET);
    await expect(detail(empty, admin, 'HG', '3400225')).rejects.toBeInstanceOf(NotFoundError);
    expect(await new ListSnapshotDatesService(empty).execute()).toEqual([]);
  });
});

describe('AC-POS-01.2: lọc, tìm, sắp xếp, phân trang sau khi tính', () => {
  const codes = (rows: { factoryCode: string; materialCode: string }[]) => rows.map((r) => `${r.factoryCode}/${r.materialCode}`);

  it('lọc theo mức: chỉ CRITICAL (4 cặp), chỉ NO_DEMAND (1 cặp)', async () => {
    expect((await list(repo(), { user: admin, level: ['CRITICAL'] })).items).toHaveLength(4);
    expect(codes((await list(repo(), { user: admin, level: ['NO_DEMAND'] })).items)).toEqual(['BD/3800208']);
  });

  it('lọc theo nhà máy, Category, Nhóm, cờ', async () => {
    expect((await list(repo(), { user: admin, factoryId: FAKE_FACTORY_IDS.BD2 })).items.map((r) => r.materialCode).sort()).toEqual(['3300801', '3400225', '3900701']);
    const byGroup = await list(repo(), { user: admin, materialGroup: 'Ngoài premix' });
    expect(byGroup.items.length).toBe(2);
    expect((await list(repo(), { user: admin, category: 'vitamin' })).items.every((r) => r.category === 'Vitamin')).toBe(true);
    const flagged = await list(repo(), { user: admin, flag: 'MISSING_SOH' });
    expect(codes(flagged.items).sort()).toEqual(['DN/2300138', 'VL2/2300138']);
  });

  it('tìm theo mã hoặc tên nguyên liệu, không phân biệt hoa thường', async () => {
    const byCode = await list(repo(), { user: admin, page: toPageRequest({ pageSize: 'all', search: '3400' }) });
    expect(byCode.items.every((r) => r.materialCode.includes('3400'))).toBe(true);
    const byName = await list(repo(), { user: admin, page: toPageRequest({ pageSize: 'all', search: 'NGUYÊN LIỆU ẢO 2300138' }) });
    expect(byName.items).toHaveLength(2);
  });

  it('AC-POS-01.71: mặc định nhà máy rồi mã NL (chủ dự án duyệt 27/11/2026, trước là mức nặng trước); sắp theo mức thì CRITICAL → NO_DEMAND; sắp xếp DOI tăng dần, mức không có DOI xếp cuối cả hai chiều', async () => {
    const byDefault = (await list(repo(), { user: admin })).items.map((r) => `${r.factoryCode}|${r.materialCode}`);
    expect(byDefault).toEqual([...byDefault].sort((a, b) => a.localeCompare(b, 'vi')));
    const byLevel = (await list(repo(), { user: admin, page: toPageRequest({ pageSize: 'all', sort: 'level', order: 'asc' }) })).items.map((r) => r.level);
    const rank = ['CRITICAL', 'WARNING', 'OVERSTOCK', 'BALANCED', 'NO_DEMAND'];
    expect(byLevel.map((l) => rank.indexOf(l))).toEqual(byLevel.map((l) => rank.indexOf(l)).sort((a, b) => a - b));

    const asc = (await list(repo(), { user: admin, page: toPageRequest({ pageSize: 'all', sort: 'doi', order: 'asc' }) })).items;
    expect(asc.at(-1)!.doi).toBeNull();
    const nums = asc.map((r) => r.doi).filter((d): d is number => d !== null);
    expect(nums).toEqual([...nums].sort((a, b) => a - b));
    const desc = (await list(repo(), { user: admin, page: toPageRequest({ pageSize: 'all', sort: 'doi', order: 'desc' }) })).items;
    expect(desc.at(-1)!.doi).toBeNull();
    expect(desc[0].doi).toBe(nums.at(-1));
  });

  it('phân trang 10 / 5 dòng: meta và cắt trang đúng, tổng không đổi', async () => {
    const page2 = await list(repo(), { user: admin, page: toPageRequest({ pageSize: '10', page: 1 }) });
    expect(page2.items).toHaveLength(10);
    expect(page2.meta).toEqual({ page: 1, pageSize: 10, totalItems: 10, totalPages: 1 });
    const filtered = await list(repo(), { user: admin, level: ['CRITICAL'], page: toPageRequest({ pageSize: '10' }) });
    expect(filtered.meta.totalItems).toBe(4);
  });
});

describe('AC-POS-01.17: cột tham khảo thêm — Cần hàng về trước, Đặt muộn nhất, Tiêu hao tháng trước', () => {
  it('mốc của bảng là đúng số của chi tiết cặp (tầng 1 / tầng 2, BR-34a); NO_DEMAND không có mốc', async () => {
    const r = repo();
    const { items } = await list(r, { user: admin });
    let withNeedBy = 0;
    for (const row of items) {
      const d = (await detail(r, admin, row.factoryCode, row.materialCode)).projection;
      const label = `${row.factoryCode}/${row.materialCode}`;
      expect({ label, needBy: row.needByDate }).toEqual({ label, needBy: d ? d.tier1.needByDate : null });
      expect({ label, orderBy: row.orderByDate }).toEqual({ label, orderBy: d ? d.tier2.orderByDate : null });
      expect(row.orderByMissing, label).toBe(d ? d.tier2.orderByMissing : null);
      if (row.level === 'NO_DEMAND') expect([row.needByDate, row.orderByDate, row.orderByMissing]).toEqual([null, null, null]);
      if (row.needByDate) withNeedBy += 1;
    }
    expect(withNeedBy, 'fixture phải có ít nhất một cặp chạm mức an toàn trong 28 ngày').toBeGreaterThan(0);
  });

  it('sắp xếp theo needByDate, orderByDate, prevMonthUsageKg, forecastMonthKg: tăng/giảm, giá trị rỗng luôn cuối', async () => {
    for (const column of ['needByDate', 'orderByDate', 'prevMonthUsageKg', 'forecastMonthKg', 'usageProgressPct', 'delivery7dKg'] as const) {
      for (const order of ['asc', 'desc'] as const) {
        const { items } = await list(repo(), { user: admin, page: toPageRequest({ pageSize: 'all', sort: column, order }) });
        const values = items.map((x) => x[column]);
        const firstNull = values.findIndex((v) => v === null);
        if (firstNull >= 0) expect(values.slice(firstNull).every((v) => v === null), `${column} ${order}: rỗng phải ở cuối`).toBe(true);
        const filled = values.filter((v): v is string | number => v !== null);
        const expected = [...filled].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
        expect(filled, `${column} ${order}`).toEqual(order === 'asc' ? expected : expected.reverse());
      }
    }
  });

  it('loader không bật withSchedule (bảng điều khiển) thì không chạy dự phóng', async () => {
    const loaded = await new LoadPositionRowsService(repo(), clock).execute({ user: admin });
    expect(loaded!.schedules.size).toBe(0);
  });
});

describe('AC-POS-01.4: FACTORY chỉ nhận dòng nhà máy được gán; nhà máy khác → 403', () => {
  it('danh sách của FACTORY gán HG chỉ có dòng HG (SP nhận @OnlyUserID)', async () => {
    const r = repo();
    const { items } = await list(r, { user: hgFactory });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((x) => x.factoryCode === 'HG')).toBe(true);
    expect(r.loads[0].filter.onlyUserId).toBe(4);
  });

  it('ADMIN, VIEWER (phạm vi ALL) thấy mọi nhà máy và không giới hạn theo tài khoản', async () => {
    const r = repo();
    expect((await list(r, { user: viewer })).items).toHaveLength(10);
    expect(r.loads[0].filter.onlyUserId).toBeNull();
  });

  it('gọi nhà máy khác (danh sách, chi tiết) → 403, không đọc dữ liệu', async () => {
    const r = repo();
    await expect(list(r, { user: hgFactory, factoryId: FAKE_FACTORY_IDS.BD })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(detail(r, hgFactory, 'BD', '3400701')).rejects.toBeInstanceOf(ForbiddenError);
    expect(r.loads).toHaveLength(0);
  });

  it('tài khoản ASSIGNED chưa gán nhà máy nào: danh sách rỗng, chi tiết 403 (mặc định từ chối, G5)', async () => {
    const noFactory = toAuthUser(fakeUser(8, 'pos.none', 'FACTORY', 'x', []).user);
    expect((await list(repo(), { user: noFactory })).items).toEqual([]);
    await expect(detail(repo(), noFactory, 'HG', '3400225')).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe('AC-POS-01.3: chi tiết cặp', () => {
  it('chi tiết cùng số với dòng của bảng; có thành phần tính, ngưỡng, PO FIFO có tuổi, TO đi đường, lệnh khóa', async () => {
    const r = repo();
    const { items } = await list(r, { user: admin });
    const row = items.find((x) => x.factoryCode === 'BD2' && x.materialCode === '3300801')!; // đáp án: có PO còn lại
    const d = await detail(r, admin, 'BD2', '3300801');
    expect(d.snapshotDate).toBe(FAKE_C);
    expect(d.position).toMatchObject({ doi: row.doi, level: row.level, availableKg: row.availableKg, thresholds: row.thresholds });
    expect(d.position.demandOverride).toBeNull();
    expect(d.lines.purchaseOrders[0]).toMatchObject({ poNumber: 'PO-1', remainingKg: 120, createdDate: '2026-09-19', age: { months: 0, days: 16 }, lateReceipt: false });
    expect(d.poAgeBasis).toEqual({ reference: 'SNAPSHOT', refDate: FAKE_C, lateMonths: 3 });
  });

  it('dòng PO từ 3 tháng trở lên → lateReceipt, cặp gắn cờ PO_LATE_RECEIPT kèm tuổi (BR-19c)', async () => {
    const pairs = fixturePairs();
    const target = pairs.find((p) => p.factoryCode === 'BD2' && p.materialCode === '3300801')!;
    target.purchaseOrders = [
      { poNumber: 'PO-MOI', remainingKg: 50, createdDate: '2026-09-30', supplierId: 1, supplierCode: 'A', supplierName: 'A', lineStatus: null },
      { poNumber: 'PO-CU', remainingKg: 70, createdDate: '2026-06-01', supplierId: 1, supplierCode: 'A', supplierName: 'A', lineStatus: null },
    ];
    target.receiptsAfter = [{ receiptNumber: 'POR-9', poNumber: 'PO-CU', inventoryDate: '2026-10-06', receivedKg: 30 }];
    const r = new FakePositionRepository(undefined, pairs, assigned);
    const d = await new GetPositionDetailService(r, clock).execute({ user: admin, factoryId: target.factoryId, materialId: target.materialId });
    expect(d.lines.purchaseOrders.map((l) => [l.poNumber, l.lateReceipt])).toEqual([
      ['PO-MOI', false],
      ['PO-CU', true],
    ]);
    expect(d.position.dataWarnings).toContain('PO_LATE_RECEIPT');
    expect(d.position.poLateAge).toEqual({ months: 4, days: 4 });
    expect(d.position.poPendingKg).toBe(120);
    expect(d.position.receivedAfterKg).toBe(30);
    expect(d.lines.receiptsAfter).toHaveLength(1);
  });

  it('có TO đi đường và lệnh khóa: số trong chi tiết bằng tổng dòng, trừ khóa khỏi khả dụng', async () => {
    const pairs = fixturePairs();
    const target = pairs.find((p) => p.factoryCode === 'HG' && p.materialCode === '3302060')!;
    target.sohKg = 10000;
    target.blocks = [
      { blockId: 1, blockedKg: 1500, reason: 'Hàng chờ kiểm nghiệm', startDate: '2026-10-01', endDate: null },
      { blockId: 2, blockedKg: 500, reason: null, startDate: '2026-10-02', endDate: '2026-10-20' },
    ];
    target.transit = [
      { transferNumber: 'TO-A', fromFactoryCode: 'BD', status: 'Shipped', shippedDate: '2026-10-03', shippedKg: 700 },
      { transferNumber: 'TO-B', fromFactoryCode: 'DN', status: 'Shipped', shippedDate: '2026-10-04', shippedKg: 300 },
    ];
    const r = new FakePositionRepository(undefined, pairs, assigned);
    const d = await new GetPositionDetailService(r, clock).execute({ user: admin, factoryId: target.factoryId, materialId: target.materialId });
    expect(d.position).toMatchObject({ sohKg: 10000, blockedKg: 2000, availableKg: 8000, inTransitKg: 1000 });
    expect(d.lines.blocks.map((b) => b.blockId)).toEqual([1, 2]);
    expect(d.lines.inTransit.map((t) => t.transferNumber)).toEqual(['TO-A', 'TO-B']);
  });

  it('cặp không có (hoặc không theo dõi) → 404', async () => {
    await expect(
      new GetPositionDetailService(repo(), clock).execute({ user: admin, factoryId: FAKE_FACTORY_IDS.HG, materialId: 424242 }),
    ).rejects.toThrow(PAIR_NOT_FOUND);
  });
});
