// Domain R1 "Lịch nhập" (F10, M15; BR-76, BR-74, BR-75) — đáp án tính tay theo AC-RPT-01.2, .3, .4, .5, .6, .9, .10 trong
// docs/chuyen-giao/USER-STORIES.md (G4). Số liệu mẫu R1: nhà máy BD; C = 18/11/2026; L = TransferLeadDays = 2.
import { describe, expect, it } from 'vitest';
import {
  buildInboundSchedule,
  sortInboundRows,
  INBOUND_SERIES,
  type FactoryRef,
  type InboundScheduleInput,
  type InboundScheduleRow,
  type InboundTransferRow,
} from '../../src/modules/reports/domain/inboundSchedule.js';

const BD: FactoryRef = { factoryId: 1, factoryCode: 'BD', factoryName: 'Bình Dương' };
const DN: FactoryRef = { factoryId: 2, factoryCode: 'DN', factoryName: 'Đồng Nai' };
const LA: FactoryRef = { factoryId: 3, factoryCode: 'LA', factoryName: 'Long An' };
const A = { supplierId: 1, supplierCode: 'A', supplierName: 'NCC A' };
const B = { supplierId: 2, supplierCode: 'B', supplierName: 'NCC B' };

const to = (over: Partial<InboundTransferRow>): InboundTransferRow => ({
  transferNumber: 'TO',
  materialId: 1,
  from: DN,
  to: BD,
  transferStatus: 'Shipped',
  shippedDate: null,
  receivedDate: null,
  transferQtyKg: 0,
  shippedQtyKg: 0,
  receivedQtyKg: 0,
  plannedShipDate: null,
  ...over,
});

/** Số liệu R1 của US-RPT-01: kế hoạch A, phiếu nhận A và B, ba TO, một đề nghị SENT. */
function sample(over: Partial<InboundScheduleInput> = {}): InboundScheduleInput {
  return {
    range: { from: '2026-11-16', to: '2026-11-29', granularity: 'week' },
    snapshotDate: '2026-11-18',
    leadDays: 2,
    plans: [
      { ...BD, ...A, planDate: '2026-11-17', plannedQtyKg: 10000 },
      { ...BD, ...A, planDate: '2026-11-20', plannedQtyKg: 8000 },
      { ...BD, ...A, planDate: '2026-11-24', plannedQtyKg: 12000 },
    ],
    receipts: [
      { ...BD, ...A, inventoryDate: '2026-11-17', receivedQtyKg: 9500 },
      { ...BD, ...B, inventoryDate: '2026-11-18', receivedQtyKg: 2000 },
    ],
    transfers: [
      to({ transferNumber: 'TO-1', transferStatus: 'Received', shippedDate: '2026-11-14', receivedDate: '2026-11-18', shippedQtyKg: 3000, receivedQtyKg: 3000 }),
      to({ transferNumber: 'TO-2', shippedDate: '2026-11-18', shippedQtyKg: 1500 }),
      to({ transferNumber: 'TO-3', from: BD, to: LA, shippedDate: '2026-11-17', shippedQtyKg: 1000 }),
    ],
    requests: [{ requestCode: 'TR-1', materialId: 1, from: DN, to: BD, requestedQtyKg: 2500, needByDate: '2026-11-25' }],
    visibleFactoryIds: null,
    factoryId: BD.factoryId,
    ...over,
  };
}

const find = (rows: InboundScheduleRow[], period: string, type: string, code: string) => rows.find((r) => r.periodKey === period && r.sourceType === type && r.sourceCode === code);
const total = (rows: InboundScheduleRow[], period: string, pick: (r: InboundScheduleRow) => number) => rows.filter((r) => r.periodKey === period).reduce((s, r) => s + pick(r), 0);

describe('AC-RPT-01.2: số liệu R1, hai tuần T1 (16/11) và T2 (23/11)', () => {
  const { rows } = buildInboundSchedule(sample());
  const T1 = '2026-11-16';
  const T2 = '2026-11-23';

  it('T1 NCC: đã nhận 11.500, kế hoạch đến C 10.000, chênh +1.500, kế hoạch sau C 8.000, nhập NCC 19.500', () => {
    const ncc = rows.filter((r) => r.periodKey === T1 && r.sourceType === 'SUPPLIER');
    expect(ncc.reduce((s, r) => s + r.receivedKg, 0)).toBe(11500);
    expect(ncc.reduce((s, r) => s + r.plannedToSnapshotKg, 0)).toBe(10000);
    expect(ncc.reduce((s, r) => s + (r.diffKg ?? 0), 0)).toBe(1500);
    expect(ncc.reduce((s, r) => s + r.expectedAfterSnapshotKg, 0)).toBe(8000);
    expect(ncc.reduce((s, r) => s + r.totalInboundKg, 0)).toBe(19500);
  });

  it('T1 nội bộ: đã nhận 3.000, dự kiến 1.500 (TO xuất 18/11 đặt ở max(18/11 + 2, 19/11) = 20/11); tổng nhập 24.000; xuất nội bộ 1.000', () => {
    const internal = rows.filter((r) => r.periodKey === T1 && r.sourceType === 'INTERNAL');
    expect(internal.reduce((s, r) => s + r.receivedKg, 0)).toBe(3000);
    expect(internal.reduce((s, r) => s + r.expectedAfterSnapshotKg, 0)).toBe(1500);
    expect(total(rows, T1, (r) => r.totalInboundKg)).toBe(24000);
    expect(total(rows, T1, (r) => r.internalShippedKg)).toBe(1000);
  });

  it('T2: NCC kế hoạch 12.000, nội bộ dự kiến 2.500 (đề nghị SENT ngày cần 25/11), tổng nhập 14.500, xuất nội bộ 0', () => {
    expect(find(rows, T2, 'SUPPLIER', 'A')).toMatchObject({ expectedAfterSnapshotKg: 12000, receivedKg: 0, plannedToSnapshotKg: 0, totalInboundKg: 12000 });
    expect(find(rows, T2, 'INTERNAL', 'DN')).toMatchObject({ expectedAfterSnapshotKg: 2500, totalInboundKg: 2500 });
    expect(total(rows, T2, (r) => r.totalInboundKg)).toBe(14500);
    expect(total(rows, T2, (r) => r.internalShippedKg)).toBe(0);
  });

  it('AC-RPT-01.5: NCC A có kế hoạch 17/11 10.000 chỉ nhận 9.500 → chênh −500, 500 thiếu KHÔNG dời sang sau C; NCC B không kế hoạch → +2.000', () => {
    const a = find(rows, T1, 'SUPPLIER', 'A')!;
    expect(a).toMatchObject({ plannedToSnapshotKg: 10000, receivedKg: 9500, diffKg: -500, expectedAfterSnapshotKg: 8000, totalInboundKg: 17500 });
    expect(find(rows, T1, 'SUPPLIER', 'B')).toMatchObject({ plannedToSnapshotKg: 0, receivedKg: 2000, diffKg: 2000, expectedAfterSnapshotKg: 0, totalInboundKg: 2000 });
  });

  it('dòng nội bộ: chênh là null; dòng BD → LA chỉ có xuất 1.000, không nhập', () => {
    expect(find(rows, T1, 'INTERNAL', 'DN')!.diffKg).toBeNull();
    expect(find(rows, T1, 'INTERNAL', 'LA')).toMatchObject({ internalShippedKg: 1000, totalInboundKg: 0, receivedKg: 0 });
  });

  it('khối chart: bốn phần mỗi kỳ cộng trên toàn bộ dòng; tóm tắt kỳ lớn nhất T1 = 24.000, tổng 38.500', () => {
    const { chart } = buildInboundSchedule(sample());
    expect(chart.series).toEqual(INBOUND_SERIES);
    expect(chart.series.map((s) => s.key)).toEqual(['supplierReceived', 'supplierPlanned', 'internalReceived', 'internalExpected']);
    const at = (period: string, series: string) => chart.points.find((p) => p.period === period && p.series === series)?.value;
    expect([at(T1, 'supplierReceived'), at(T1, 'supplierPlanned'), at(T1, 'internalReceived'), at(T1, 'internalExpected')]).toEqual([11500, 8000, 3000, 1500]);
    expect([at(T2, 'supplierPlanned'), at(T2, 'internalExpected')]).toEqual([12000, 2500]);
    expect(chart.points.some((p) => p.value === 0)).toBe(false);
    expect(chart.summary).toEqual({ maxPeriod: T1, maxValue: 24000, total: 38500 });
  });
});

describe('AC-RPT-01.3: đặt ngày dự kiến (C = 18/11, L = 2), kỳ ngày để đọc đúng ngày', () => {
  const range = { from: '2026-11-16', to: '2026-11-29', granularity: 'day' as const };

  it('TO xuất 10/11 chưa nhận → 19/11 (max(12/11, 19/11)); đề nghị SENT ngày cần 15/11 đã qua → 19/11', () => {
    const { rows } = buildInboundSchedule(
      sample({
        range,
        plans: [],
        receipts: [],
        transfers: [to({ shippedDate: '2026-11-10', shippedQtyKg: 700 })],
        requests: [{ requestCode: 'TR-2', materialId: 1, from: DN, to: BD, requestedQtyKg: 400, needByDate: '2026-11-15' }],
      }),
    );
    expect(rows.filter((r) => r.expectedAfterSnapshotKg > 0).map((r) => [r.periodKey, r.expectedAfterSnapshotKg])).toEqual([['2026-11-19', 1100]]);
    // Ngày xuất 10/11 ngoài khoảng nên không vào xuất nội bộ; đề nghị SENT đã qua: xuất nội bộ của DN đặt 19/11 (không hiện vì lọc BD).
    expect(rows.every((r) => r.internalShippedKg === 0)).toBe(true);
  });

  it('TO Created có ngày xuất dự kiến 24/11 từ DN sang BD → BD nhận 26/11, DN xuất 24/11', () => {
    const created = to({ transferStatus: 'Created', plannedShipDate: '2026-11-24', transferQtyKg: 900 });
    const bd = buildInboundSchedule(sample({ range, plans: [], receipts: [], transfers: [created], requests: [] }));
    expect(bd.rows.map((r) => [r.periodKey, r.sourceCode, r.expectedAfterSnapshotKg])).toEqual([['2026-11-26', 'DN', 900]]);
    const dn = buildInboundSchedule(sample({ range, plans: [], receipts: [], transfers: [created], requests: [], factoryId: DN.factoryId }));
    expect(dn.rows.map((r) => [r.periodKey, r.sourceCode, r.internalShippedKg, r.totalInboundKg])).toEqual([['2026-11-24', 'BD', 900, 0]]);
  });

  it('đề nghị SENT DN → BD ngày cần 25/11 → BD nhận dự kiến và DN xuất dự kiến cùng 25/11', () => {
    const request = { requestCode: 'TR-3', materialId: 1, from: DN, to: BD, requestedQtyKg: 2500, needByDate: '2026-11-25' };
    const bd = buildInboundSchedule(sample({ range, plans: [], receipts: [], transfers: [], requests: [request] }));
    expect(bd.rows.map((r) => [r.periodKey, r.expectedAfterSnapshotKg])).toEqual([['2026-11-25', 2500]]);
    const dn = buildInboundSchedule(sample({ range, plans: [], receipts: [], transfers: [], requests: [request], factoryId: DN.factoryId }));
    expect(dn.rows.map((r) => [r.periodKey, r.internalShippedKg])).toEqual([['2026-11-25', 2500]]);
  });
});

describe('AC-RPT-01.6 (BR-74): kỳ không trọn', () => {
  it('khoảng 18/11 – 29/11, kỳ tuần: T1 có nhãn "kỳ không trọn", chỉ cộng 18/11 → 22/11; phiếu A 17/11 không tính; tổng nhập 14.500', () => {
    const { rows, periods } = buildInboundSchedule(sample({ range: { from: '2026-11-18', to: '2026-11-29', granularity: 'week' } }));
    const T1 = '2026-11-16';
    expect(periods[0]).toMatchObject({ key: T1, partial: true });
    expect(periods[1]).toMatchObject({ key: '2026-11-23', partial: false });
    const ncc = rows.filter((r) => r.periodKey === T1 && r.sourceType === 'SUPPLIER');
    expect(ncc.reduce((s, r) => s + r.receivedKg, 0)).toBe(2000);
    expect(ncc.reduce((s, r) => s + r.plannedToSnapshotKg, 0)).toBe(0);
    expect(ncc.reduce((s, r) => s + r.expectedAfterSnapshotKg, 0)).toBe(8000);
    expect(find(rows, T1, 'SUPPLIER', 'A')!.receivedKg).toBe(0);
    const internal = rows.filter((r) => r.periodKey === T1 && r.sourceType === 'INTERNAL');
    expect([internal.reduce((s, r) => s + r.receivedKg, 0), internal.reduce((s, r) => s + r.expectedAfterSnapshotKg, 0)]).toEqual([3000, 1500]);
    expect(total(rows, T1, (r) => r.totalInboundKg)).toBe(14500);
    expect(rows.find((r) => r.periodKey === T1)!.periodPartial).toBe(true);
  });
});

describe('AC-RPT-01.4: không tính trùng', () => {
  it('đề nghị đã MATCHED, EXPIRED, CANCELLED không có trong dữ liệu vào (SP chỉ trả SENT); TO đã nhận không còn là dự kiến', () => {
    // Mỗi (số TO, nguyên liệu) một dòng: TO-1 đã nhận chỉ tính một lần ở "đã nhận", không thêm vào dự kiến.
    const { rows } = buildInboundSchedule(sample({ requests: [] }));
    const dn = find(rows, '2026-11-16', 'INTERNAL', 'DN')!;
    expect(dn.receivedKg).toBe(3000);
    expect(dn.expectedAfterSnapshotKg).toBe(1500);
    expect(find(rows, '2026-11-23', 'INTERNAL', 'DN')).toBeUndefined();
  });
});

describe('AC-RPT-01.9 (BR-75): phạm vi nhà máy', () => {
  it('tài khoản gán BD: có dòng "Nội bộ từ DN" kèm mã, tên DN; không có dòng nào của nhà máy DN hay LA', () => {
    const { rows } = buildInboundSchedule(sample({ visibleFactoryIds: [BD.factoryId], factoryId: null }));
    expect(new Set(rows.map((r) => r.factoryCode))).toEqual(new Set(['BD']));
    expect(find(rows, '2026-11-16', 'INTERNAL', 'DN')).toMatchObject({ sourceName: 'Đồng Nai', factoryCode: 'BD' });
    expect(find(rows, '2026-11-16', 'INTERNAL', 'LA')).toBeDefined(); // nhà máy bên kia vẫn hiện làm nguồn (BR-45)
  });

  it('phạm vi ALL không chọn nhà máy → có dòng của cả ba nhà máy', () => {
    const { rows } = buildInboundSchedule(sample({ visibleFactoryIds: null, factoryId: null }));
    expect(new Set(rows.map((r) => r.factoryCode))).toEqual(new Set(['BD', 'DN', 'LA']));
  });
});

describe('AC-RPT-01.10 và dữ liệu biên', () => {
  it('khoảng không có gì → không dòng, không điểm, tóm tắt rỗng, vẫn đủ các kỳ', () => {
    const r = buildInboundSchedule(sample({ plans: [], receipts: [], transfers: [], requests: [] }));
    expect(r.rows).toEqual([]);
    expect(r.chart.points).toEqual([]);
    expect(r.chart.summary).toEqual({ maxPeriod: null, maxValue: null, total: 0 });
    expect(r.periods).toHaveLength(2);
  });

  it('chưa có ngày chốt: mọi dòng là kế hoạch, dự kiến (không có "đã nhận")', () => {
    const { rows } = buildInboundSchedule(sample({ snapshotDate: null, receipts: [], transfers: [], requests: [] }));
    expect(rows.every((r) => r.receivedKg === 0 && r.plannedToSnapshotKg === 0)).toBe(true);
    expect(rows.reduce((s, r) => s + r.expectedAfterSnapshotKg, 0)).toBe(30000);
  });

  it('kỳ tháng gom cả hai tuần vào một dòng mỗi nguồn', () => {
    const { rows } = buildInboundSchedule(sample({ range: { from: '2026-11-16', to: '2026-11-30', granularity: 'month' } }));
    expect(find(rows, '2026-11', 'SUPPLIER', 'A')).toMatchObject({ plannedToSnapshotKg: 10000, receivedKg: 9500, expectedAfterSnapshotKg: 20000, totalInboundKg: 29500 });
  });
});

describe('AC-RPT-01.7: sắp xếp (Q-124)', () => {
  const { rows } = buildInboundSchedule(sample());

  it('mặc định: kỳ tăng dần rồi nhà máy, loại nguồn, mã nguồn', () => {
    expect(rows.map((r) => `${r.periodKey}/${r.sourceType}/${r.sourceCode}`)).toEqual([
      '2026-11-16/INTERNAL/DN',
      '2026-11-16/INTERNAL/LA',
      '2026-11-16/SUPPLIER/A',
      '2026-11-16/SUPPLIER/B',
      '2026-11-23/INTERNAL/DN',
      '2026-11-23/SUPPLIER/A',
    ]);
  });

  it('theo tổng nhập giảm dần; chênh tăng dần đẩy dòng nội bộ (chênh null) xuống cuối', () => {
    expect(sortInboundRows(rows, 'totalInboundKg', 'desc').map((r) => r.totalInboundKg)).toEqual([17500, 12000, 4500, 2500, 2000, 0]);
    const diff = sortInboundRows(rows, 'diffKg', 'asc');
    expect(diff.slice(0, 3).map((r) => r.diffKg)).toEqual([-500, 0, 2000]);
    expect(diff.slice(3).every((r) => r.diffKg === null)).toBe(true);
    expect(sortInboundRows(rows, 'diffKg', 'desc').slice(-3).every((r) => r.diffKg === null)).toBe(true);
  });
});
