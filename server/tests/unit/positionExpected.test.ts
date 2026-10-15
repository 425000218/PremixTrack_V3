// AC-04.01 (TASK-003): vị thế 10 cặp tại ngày chốt 05/10/2026 so với đáp án tính bằng Excel
// (fixtures/position-expected.json, sinh từ docs/tasks/TASK-003-mau-tinh-tay.xlsx, không sửa tay).
// Khớp đến 0,01 kg (tiêu hao/ngày) và 0,1 ngày (DOI, số ngày được bảo vệ); lượng kg, mức, ngưỡng, ngày hết hàng, cờ: khớp đúng.
// Đầu vào dựng như bộ nạp: số kg của file làm tròn thường từng số (BR-01a, roundKg), Movement là MTD theo ngày chốt (BR-15a).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { roundKg } from '../../src/modules/import/domain/quantity.js';
import type { SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import { actualUsage, type WipIssueMtd } from '../../src/modules/position/domain/actualUsage.js';
import { calculatePosition, type PositionInput } from '../../src/modules/position/domain/calculatePosition.js';

interface ExpectedPair {
  stt: number;
  factoryCode: string;
  materialCode: string;
  why: string;
  input: {
    sohRaw: number | null;
    blockedKg: number;
    forecastRaw: number | null;
    wipIssueMtdRawOct: Record<string, number | null>;
    wipIssueMtdRawSep: Record<string, number | null>;
    overrideWarningDays: number | null;
    overrideOverstockDays: number | null;
    inTransitKg: number;
    poPendingKg: number;
    /** Ngày tạo PO cũ nhất trong các dòng còn lại > 0 ở bản 05/10 (TASK-034); null khi không có PO. */
    poOldestCreatedDate: string | null;
  };
  expected: {
    sohKg: number;
    availableKg: number;
    stdDailyKg: number | null;
    mtdUsageKg: number | null;
    activeDays: number;
    actualDailyKg: number;
    dailyKg: number;
    doi: number | null;
    level: string;
    thresholds: { criticalDays: number; warningDays: number; overstockDays: number; source: string };
    stockoutDate: string | null;
    inTransitKg: number;
    poPendingKg: number;
    coverDoi: number | null;
    dataWarnings: string[];
  };
}

const fixture = JSON.parse(readFileSync(path.resolve(__dirname, '../fixtures/position-expected.json'), 'utf8')) as {
  snapshotDate: string;
  config: Omit<SystemConfig, 'actualWindowDays'>;
  pairs: ExpectedPair[];
};
const C = fixture.snapshotDate;
const config: SystemConfig = { ...fixture.config, actualWindowDays: 14 }; // BR-07 không dùng cửa sổ này (Q-025)

/** Ngày chốt có dòng Movement → MTD đã làm tròn như bộ nạp. */
function history(p: ExpectedPair): WipIssueMtd[] {
  return Object.entries({ ...p.input.wipIssueMtdRawSep, ...p.input.wipIssueMtdRawOct })
    .filter((e): e is [string, number] => e[1] !== null)
    .map(([snapshotDate, raw]) => ({ snapshotDate, wipIssueMtdKg: roundKg(raw) }));
}

function inputOf(p: ExpectedPair): PositionInput {
  const i = p.input;
  const override = i.overrideWarningDays === null && i.overrideOverstockDays === null ? null : { warningDays: i.overrideWarningDays, overstockDays: i.overrideOverstockDays };
  return {
    snapshotDate: C,
    today: C,
    sohKg: i.sohRaw === null ? null : roundKg(i.sohRaw),
    forecastMonthKg: i.forecastRaw === null ? null : roundKg(i.forecastRaw),
    forecastVersionDate: null,
    demandOverride: null,
    usage: actualUsage(C, history(p)),
    config,
    override,
    supply: {
      blockedKg: i.blockedKg,
      inTransitKg: i.inTransitKg,
      // Một dòng đại diện: BR-19b chỉ cộng tổng; BR-19c (TASK-034) chỉ cần dòng có ngày tạo cũ nhất (tuổi lớn nhất).
      purchaseOrders: i.poPendingKg > 0 ? [{ poNumber: 'PO', remainingKg: i.poPendingKg, createdDate: i.poOldestCreatedDate }] : [],
      poPendingLoaded: true,
      receivedAfterKg: 0,
      deliveryPlans: [],
    },
  };
}

/** |thực tế − đáp án| ≤ sai số cho phép; null phải khớp null. */
function expectClose(label: string, actual: number | null, expected: number | null, tolerance: number) {
  if (expected === null || actual === null) {
    expect(actual, label).toBe(expected);
    return;
  }
  expect(Math.abs(actual - expected), `${label}: ${actual} so với đáp án ${expected}`).toBeLessThanOrEqual(tolerance + 1e-9);
}

describe('AC-04.01: vị thế khớp đáp án tính tay (TASK-003, ngày chốt 05/10/2026)', () => {
  it('fixture đủ 10 cặp, phủ 5 mức và có cặp dưới 3 ngày chạy máy (AC-T3.01, AC-T3.02)', () => {
    expect(fixture.pairs).toHaveLength(10);
    expect(new Set(fixture.pairs.map((p) => p.expected.level))).toEqual(new Set(['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND']));
    expect(fixture.pairs.some((p) => p.expected.activeDays > 0 && p.expected.activeDays < config.minActiveDays)).toBe(true);
  });

  it.each(fixture.pairs.map((p) => [`${p.stt}. ${p.factoryCode} · ${p.materialCode} — ${p.expected.level}`, p] as const))('%s', (_, p) => {
    const r = calculatePosition(inputOf(p));
    const e = p.expected;

    expect({ sohKg: r.sohKg, availableKg: r.availableKg, mtdUsageKg: r.mtdUsageKg, activeDays: r.activeDays }).toEqual({
      sohKg: e.sohKg,
      availableKg: e.availableKg,
      mtdUsageKg: e.mtdUsageKg,
      activeDays: e.activeDays,
    });
    expectClose('stdDailyKg', r.stdDailyKg, e.stdDailyKg, 0.01);
    expectClose('actualDailyKg', r.actualDailyKg, e.actualDailyKg, 0.01);
    expectClose('dailyKg', r.dailyKg, e.dailyKg, 0.01);
    expectClose('doi', r.doi, e.doi, 0.1);
    expectClose('coverDoi', r.coverDoi, e.coverDoi, 0.1);

    expect(r.level).toBe(e.level);
    expect(r.thresholds).toEqual(e.thresholds);
    expect(r.stockoutDate).toBe(e.stockoutDate);
    expect({ inTransitKg: r.inTransitKg, poPendingKg: r.poPendingKg }).toEqual({ inTransitKg: e.inTransitKg, poPendingKg: e.poPendingKg });
    expect([...r.dataWarnings].sort()).toEqual(e.dataWarnings);
  });
});
