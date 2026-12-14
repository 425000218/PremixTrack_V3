// TO chờ xuất, chờ về và "sau xuất" (BR-81, BR-82; AC-POS-01.95 → .102, .106). Đáp án TÍNH TAY (G4) theo số liệu mẫu của AC:
// C = 20/11/2026, hôm nay 21/11/2026, L = 2, ngưỡng 7 / 15 / 75 ngày; D: khả dụng 5.000 kg, 100 kg/ngày, TO Created đi 200 kg sang X.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculatePosition, stockDays } from '../../src/modules/position/domain/calculatePosition.js';
import { pendingTransferItems, pendingTransferOf, type PendingTransferFacts } from '../../src/modules/position/domain/pendingTransfer.js';
import { projectStock, type PlannedTransferLine, type ProjectionInput } from '../../src/modules/position/domain/projectStock.js';
import { buildPosition } from '../../src/modules/position/services/position-row.js';
import { FAKE_C, FakePositionRepository, fixturePairs } from '../support/positionFakes.js';

const C = '2026-11-20';
const TODAY = '2026-11-21';
const thresholds = { criticalDays: 7, warningDays: 15, overstockDays: 75, source: 'DEFAULT' as const };
const D: PendingTransferFacts = { snapshotDate: C, hasStock: true, availableKg: 5000, dailyKg: 100, thresholds };
const line = (direction: 'OUT' | 'IN', qtyKg: number, plannedShipDate = '2026-11-23', transferNumber = 'HQ/TO/1'): PlannedTransferLine & { otherFactoryCode: string } => ({
  transferNumber,
  direction,
  plannedShipDate,
  qtyKg,
  leadDays: 2,
  otherFactoryCode: 'X',
});
const out = (kg: number) => pendingTransferOf(D, [line('OUT', kg)])!;

describe('BR-81, BR-82: chờ xuất, chờ về và sau xuất', () => {
  it('AC-POS-01.94: TO 200 kg D → X: D chờ xuất 200, X chờ về 200 (không có sau xuất)', () => {
    expect(pendingTransferOf(D, [line('OUT', 200)])).toMatchObject({ outKg: 200, outCount: 1, inKg: 0, inCount: 0 });
    expect(pendingTransferOf({ ...D, availableKg: 500 }, [line('IN', 200)])).toEqual({ outKg: 0, outCount: 0, inKg: 200, inCount: 1, afterShip: null });
    expect(pendingTransferOf(D, [])).toBeNull();
  });

  it('AC-POS-01.95: hai TO đi (200 + 800) và một TO đến 150 không bù trừ nhau: 1.000 (2 TO) và 150 (1 TO)', () => {
    const r = pendingTransferOf(D, [line('OUT', 200), line('OUT', 800), line('IN', 150)])!;
    expect([r.outKg, r.outCount, r.inKg, r.inCount]).toEqual([1000, 2, 150, 1]);
    expect(r.afterShip).toEqual({ remainingKg: 4000, doi: 40, level: 'BALANCED' }); // chờ về không cộng vào
  });

  it('AC-POS-01.96: sau xuất của D = 4.800 kg ÷ 100 = 48,0 ngày, Cân đối', () => {
    expect(out(200).afterShip).toEqual({ remainingKg: 4800, doi: 48, level: 'BALANCED' });
  });

  it.each([
    [3500, 1500, 15, 'BALANCED'],
    [3501, 1499, 15, 'WARNING'],
    [4301, 699, 7, 'CRITICAL'],
    [5200, 0, 0, 'CRITICAL'],
  ])('AC-POS-01.97: chờ xuất %s kg → còn %s kg, hiện %s ngày, mức %s (BR-09a)', (kg, remainingKg, doi, level) => {
    expect(out(kg).afterShip).toEqual({ remainingKg, doi, level });
  });

  it('AC-POS-01.102: NO_DEMAND hoặc không có số tồn: vẫn có chờ xuất, không có sau xuất', () => {
    expect(pendingTransferOf({ ...D, dailyKg: 0 }, [line('OUT', 200)])).toMatchObject({ outKg: 200, afterShip: null });
    expect(pendingTransferOf({ ...D, hasStock: false, availableKg: 0 }, [line('OUT', 200)])).toMatchObject({ outKg: 200, afterShip: null });
  });

  it('AC-POS-01.100, AC-POS-01.101: danh sách theo ngày; ngày về = ngày xuất + 2; quá ngày khi ngày xuất trước hôm nay', () => {
    const items = pendingTransferItems(TODAY, [line('IN', 1, '2026-11-23', 'B'), line('OUT', 2, '2026-11-19', 'A'), line('OUT', 3, '2026-11-21', 'C')]);
    expect(items.map((x) => [x.transferNumber, x.date, x.overdue])).toEqual([
      ['A', '2026-11-19', true],
      ['C', '2026-11-21', false],
      ['B', '2026-11-25', false],
    ]);
    expect(pendingTransferOf(D, [line('OUT', 200, '2026-11-19')])!.outKg).toBe(200); // quá ngày vẫn tính
  });
});

describe('stockDays: một đường tính với calculatePosition (BR-09, BR-09a, BR-10)', () => {
  const expected = JSON.parse(readFileSync(path.resolve(__dirname, '../fixtures/position-expected.json'), 'utf8')) as { pairs: unknown[] };

  it('AC-POS-01.97: mọi cặp fixture: stockDays(tồn khả dụng) ra đúng DOI, ngày hết hàng, mức của bảng vị thế', async () => {
    const snapshot = await new FakePositionRepository().loadSnapshot(FAKE_C, { onlyUserId: null });
    expect(snapshot.pairs.length).toBe(expected.pairs.length);
    for (const pair of fixturePairs()) {
      const row = buildPosition(FAKE_C, FAKE_C, snapshot, pair, true).row;
      expect(stockDays(FAKE_C, row.availableKg, row.dailyKgExact, row.thresholds)).toEqual({ doiExact: row.doiExact, doi: row.doi, stockoutDate: row.stockoutDate, level: row.level });
    }
  });

  it('AC-POS-01.97: biên mức khớp calculatePosition khi tồn = tồn sau xuất (699, 1.499, 1.500, 0 kg)', () => {
    for (const sohKg of [0, 699, 700, 1499, 1500, 7500, 7501]) {
      const r = calculatePosition({
        snapshotDate: C,
        today: TODAY,
        sohKg,
        forecastMonthKg: 2600,
        forecastVersionDate: null,
        demandOverride: null,
        usage: { mtdUsageKg: null, activeDays: 0, previousMonth: null },
        config: { standardMonthDays: 26, criticalDays: 7, warningDays: 15, overstockDays: 75, overstockDaysLowUsage: 75, lowUsageKgPerMonth: 0, minActiveDays: 3, actualWindowDays: 14, poLateMonths: 3, poAgeReference: 'SNAPSHOT', deliveryDays: 7, bulkDeliveryKg: 30000 },
        override: null,
        supply: { blockedKg: 0, inTransitKg: 0, purchaseOrders: [], poPendingLoaded: true, receivedAfterKg: 0, deliveryPlans: [] },
      });
      expect(stockDays(C, sohKg, r.dailyKgExact, r.thresholds).level).toBe(r.level);
      expect(r.dailyKgExact).toBe(100);
    }
  });
});

describe('AC-POS-01.98: TO ở ba giai đoạn không bao giờ hiện 200 kg hai nơi (BR-20, BR-70)', () => {
  const sql = readFileSync(path.resolve(__dirname, '../../../database/procedures/position/usp_Position_LoadSnapshot.sql'), 'utf8');

  it('tập 6 (đi đường) loại Created; tập 17 (chờ) chỉ lấy Created', () => {
    const set = (name: string) => sql.split(new RegExp(`^\\s*-- ${name}\\s*$`, 'm'))[1].split(/^\s*-- \d+\. /m)[0];
    expect(set('6\\. Transit')).toContain("t.TransferStatus <> N'Created'");
    expect(set('17\\. PlannedTransfers')).toContain("t.TransferStatus = N'Created'");
  });

  it('Created: có chờ xuất, đi đường 0; Shipped: đi đường 200, không còn chờ; Received: cả hai trống', async () => {
    const snapshot = await new FakePositionRepository().loadSnapshot(FAKE_C, { onlyUserId: null });
    const base = { ...fixturePairs()[0], transit: [] };
    const planned = [{ ...line('IN', 200), otherFactoryCode: 'X' }];
    const transit = [{ transferNumber: 'HQ/TO/1', fromFactoryCode: 'D', status: 'Shipped', shippedDate: FAKE_C, shippedKg: 200 }];
    const row = (pair: typeof base) => buildPosition(FAKE_C, FAKE_C, snapshot, pair, true).row;
    expect([row({ ...base, plannedTransfers: planned }).pendingTransfer?.inKg, row({ ...base, plannedTransfers: planned }).inTransitKg]).toEqual([200, 0]);
    expect([row({ ...base, transit }).pendingTransfer, row({ ...base, transit }).inTransitKg]).toEqual([null, 200]);
    expect([row(base).pendingTransfer, row(base).inTransitKg]).toEqual([null, 0]);
  });
});

describe('AC-POS-01.106: dự phóng tách ngày chờ xuất, chờ về (BR-69)', () => {
  const input = (availableKg: number, plannedTransfers: PlannedTransferLine[]): ProjectionInput => ({
    snapshotDate: C,
    availableKg,
    dailyKg: 100,
    inTransitKg: 0,
    purchaseOrders: [],
    deliveryPlans: [],
    plannedTransfers,
    safetyDays: 0,
    unit: { unitKg: 700, source: 'DEFAULT_DAYS', days: 7 },
    leadTimeDays: null,
  });
  const day = (r: NonNullable<ReturnType<typeof projectStock>>, date: string) => r.days.find((d) => d.date === date)!;

  it('D: 23/11 chờ xuất 200; X: 25/11 chờ về 200; tồn từng ngày không đổi so với số có dấu', () => {
    const d = projectStock(input(5000, [line('OUT', 200)]))!;
    const x = projectStock(input(500, [line('IN', 200)]))!;
    expect(day(d, '2026-11-23')).toMatchObject({ plannedOutKg: 200, plannedInKg: 0, plannedTransferKg: -200, stock1Kg: 4500 });
    expect(day(x, '2026-11-25')).toMatchObject({ plannedOutKg: 0, plannedInKg: 200, plannedTransferKg: 200, stock1Kg: 200 });
  });

  it('cùng ngày vừa xuất vừa về bằng nhau: hai số tách riêng, không triệt tiêu thành 0', () => {
    const r = projectStock(input(5000, [line('OUT', 200, '2026-11-23'), line('IN', 200, '2026-11-21', 'HQ/TO/2')]))!;
    expect(day(r, '2026-11-23')).toMatchObject({ plannedOutKg: 200, plannedInKg: 200, plannedTransferKg: 0 });
  });
});
