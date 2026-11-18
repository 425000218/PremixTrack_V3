// Repository giả và dữ liệu ảo cho test service và e2e của module Vị thế (F04a). Không cần CSDL (BR-30: dữ liệu ảo).
// 10 cặp lấy từ fixture đáp án tính tay (fixtures/position-expected.json, ngày chốt 05/10/2026); mã nhà máy giả:
// 1 DN, 2 BD, 3 VL2, 4 HG, 5 BD1, 6 BD2 (cùng bảng với transferFakes.ts).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { roundKg } from '../../src/modules/import/domain/quantity.js';
import type { SystemConfig } from '../../src/modules/master-data/domain/thresholds.js';
import type {
  PositionPairData,
  StockFlagContext,
  PositionRepository,
  PositionSnapshot,
  PositionSnapshotFilter,
} from '../../src/modules/position/ports.js';

export interface ExpectedPair {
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
    poOldestCreatedDate: string | null;
  };
  expected: {
    sohKg: number;
    blockedKg?: number;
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

export interface PositionFixture {
  snapshotDate: string;
  config: Omit<SystemConfig, 'actualWindowDays'>;
  pairs: ExpectedPair[];
}

export const positionFixture = JSON.parse(
  readFileSync(path.resolve(__dirname, '../fixtures/position-expected.json'), 'utf8'),
) as PositionFixture;

export const FAKE_C = positionFixture.snapshotDate;
export const FAKE_FACTORY_IDS: Record<string, number> = { DN: 1, BD: 2, VL2: 3, HG: 4, BD1: 5, BD2: 6 };
/** Cấu hình như fixture, thêm các tham số BR-19c mà fixture không dùng. */
export const FAKE_CONFIG: SystemConfig = {
  ...positionFixture.config,
  actualWindowDays: 14,
  poLateMonths: 3,
  poAgeReference: 'SNAPSHOT',
  deliveryDays: 7,
  bulkDeliveryKg: 30000,
};

/** Ba tham số BR-49 → BR-51 mặc định (60 ngày, 20 ngày, 30 %); chưa nạp file Movement nào nên UNUSED_STOCK không gắn (chưa đủ dữ liệu). */
export const FAKE_STOCK_FLAGS: StockFlagContext = {
  config: { unusedStockDays: 60, reorderCoverDays: 20, usageDeviationPct: 30 },
  movementFirstDate: null,
};

/** Dựng dữ liệu thô của một cặp đúng như bộ nạp lưu (số kg làm tròn thường từng số, BR-01a). */
export function pairFromFixture(p: ExpectedPair, index: number): PositionPairData {
  const i = p.input;
  const history = Object.entries({ ...i.wipIssueMtdRawSep, ...i.wipIssueMtdRawOct })
    .filter((e): e is [string, number] => e[1] !== null)
    .map(([snapshotDate, raw]) => ({ snapshotDate, wipIssueMtdKg: roundKg(raw) }));
  const override = i.overrideWarningDays === null && i.overrideOverstockDays === null ? null : { warningDays: i.overrideWarningDays, overstockDays: i.overrideOverstockDays };
  return {
    factoryId: FAKE_FACTORY_IDS[p.factoryCode] ?? 99,
    factoryCode: p.factoryCode,
    factoryName: `Nhà máy ${p.factoryCode}`,
    materialId: 100 + index,
    materialCode: p.materialCode,
    materialName: `Nguyên liệu ảo ${p.materialCode}`,
    category: index % 2 === 0 ? 'Vitamin' : 'Khoáng',
    materialGroup: index < 8 ? 'Premix' : 'Ngoài premix',
    bagKg: 25,
    sohKg: i.sohRaw === null ? null : roundKg(i.sohRaw),
    forecastMonthKg: i.forecastRaw === null ? null : roundKg(i.forecastRaw),
    forecastVersionDate: null,
    forecastSource: i.forecastRaw === null ? null : 'DEFAULT',
    demandOverrides: [],
    override,
    safetyDays: null,
    delivery: null,
    wipIssueHistory: history,
    blocks: i.blockedKg > 0 ? [{ blockId: 900 + index, blockedKg: i.blockedKg, reason: 'Chờ kiểm nghiệm', startDate: '2026-10-01', endDate: null }] : [],
    transit: i.inTransitKg > 0 ? [{ transferNumber: `TO-${p.stt}`, fromFactoryCode: 'BD', status: 'Shipped', shippedDate: '2026-10-03', shippedKg: i.inTransitKg }] : [],
    purchaseOrders:
      i.poPendingKg > 0
        ? [{ poNumber: `PO-${p.stt}`, remainingKg: i.poPendingKg, createdDate: i.poOldestCreatedDate, supplierId: 7, supplierCode: 'NCC7', supplierName: 'NCC ảo 7', lineStatus: 'Open Order' }]
        : [],
    receiptsAfter: [],
    deliveryPlans: [],
    lastSupplier: null,
    transferInboundKg: 0,
    plannedTransfers: [],
  };
}

export function fixturePairs(): PositionPairData[] {
  return positionFixture.pairs.map(pairFromFixture);
}

/** Lọc như usp_Position_LoadSnapshot: nhà máy, nguyên liệu, phạm vi tài khoản (@OnlyUserID). */
export class FakePositionRepository implements PositionRepository {
  readonly loads: { snapshotDate: string; filter: PositionSnapshotFilter }[] = [];

  constructor(
    private readonly dates: string[] = [FAKE_C, '2026-10-04'],
    private readonly pairs: PositionPairData[] = fixturePairs(),
    private readonly assigned: (userId: number) => number[] = () => [],
    private readonly poPendingLoaded = true,
    private readonly stockFlags: StockFlagContext = FAKE_STOCK_FLAGS,
  ) {}

  async listSnapshotDates(): Promise<string[]> {
    return [...this.dates];
  }

  async loadSnapshot(snapshotDate: string, filter: PositionSnapshotFilter): Promise<PositionSnapshot> {
    this.loads.push({ snapshotDate, filter });
    const only = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    return {
      config: FAKE_CONFIG,
      stockFlags: this.stockFlags,
      poPendingLoaded: this.poPendingLoaded,
      pairs: this.pairs.filter(
        (p) =>
          (filter.factoryId === undefined || p.factoryId === filter.factoryId) &&
          (filter.materialId === undefined || p.materialId === filter.materialId) &&
          (only === null || only.includes(p.factoryId)),
      ),
    };
  }
}
