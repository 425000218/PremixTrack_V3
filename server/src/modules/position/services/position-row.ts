// Dựng một dòng vị thế từ dữ liệu thô của cặp: cộng các dòng thô thành SupplyAtC rồi gọi calculatePosition (nơi DUY NHẤT tính
// tồn khả dụng, DOI, mức, ngày hết hàng; DEC-04). Dùng chung cho GET /position và GET /position/detail để hai API luôn cùng số.
// Ở đây chỉ cộng các dòng đã được SP chọn đúng điều kiện (BR-04, BR-20, BR-16); không có công thức nghiệp vụ mới.
import type { SystemConfig } from '../../master-data/domain/thresholds.js';
import { actualUsage } from '../domain/actualUsage.js';
import { calculatePosition, type PositionResult, type SupplyAtC } from '../domain/calculatePosition.js';
import { pickDemandOverride } from '../domain/demandOverride.js';
import type { DemandOverrideRecord, PositionPairData } from '../ports.js';

export interface PositionRow extends PositionResult {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
}

const sum = (values: number[]) => values.reduce((t, v) => t + v, 0);

export function supplyOf(pair: PositionPairData, poPendingLoaded: boolean): SupplyAtC {
  return {
    blockedKg: sum(pair.blocks.map((b) => b.blockedKg)),
    inTransitKg: sum(pair.transit.map((t) => t.shippedKg)),
    purchaseOrders: pair.purchaseOrders,
    poPendingLoaded,
    receivedAfterKg: sum(pair.receiptsAfter.map((r) => r.receivedKg)),
    deliveryPlans: pair.deliveryPlans,
  };
}

export interface BuiltPosition {
  row: PositionRow;
  /** Dòng nhu cầu sửa tay đang áp dụng tại C (BR-05b); null khi dùng dự báo. */
  demandOverride: (DemandOverrideRecord & { demandKg: number }) | null;
}

export function buildPosition(snapshotDate: string, today: string, config: SystemConfig, poPendingLoaded: boolean, pair: PositionPairData): BuiltPosition {
  const demandOverride = pickDemandOverride(pair.demandOverrides, snapshotDate);
  const result = calculatePosition({
    snapshotDate,
    today,
    sohKg: pair.sohKg,
    forecastMonthKg: pair.forecastMonthKg,
    forecastVersionDate: pair.forecastVersionDate,
    demandOverride,
    usage: actualUsage(snapshotDate, pair.wipIssueHistory),
    config,
    override: pair.override,
    supply: supplyOf(pair, poPendingLoaded),
  });
  return {
    demandOverride,
    row: {
      factoryId: pair.factoryId,
      factoryCode: pair.factoryCode,
      factoryName: pair.factoryName,
      materialId: pair.materialId,
      materialCode: pair.materialCode,
      materialName: pair.materialName,
      category: pair.category,
      materialGroup: pair.materialGroup,
      ...result,
    },
  };
}
