// Dựng một dòng vị thế từ dữ liệu thô của cặp: cộng các dòng thô thành SupplyAtC rồi gọi calculatePosition (nơi DUY NHẤT tính
// tồn khả dụng, DOI, mức, ngày hết hàng; DEC-04). Dùng chung cho GET /position và GET /position/detail để hai API luôn cùng số.
// Ở đây chỉ cộng các dòng đã được SP chọn đúng điều kiện (BR-04, BR-20, BR-16); không có công thức nghiệp vụ mới.
import { actualUsage } from '../domain/actualUsage.js';
import { calculatePosition, type DataWarning, type PositionResult, type SupplyAtC } from '../domain/calculatePosition.js';
import { pickDemandOverride } from '../domain/demandOverride.js';
import { pendingTransferOf, type PendingTransfer } from '../domain/pendingTransfer.js';
import { isReorderNeeded, isUnusedStock, usageDeviation, type UsageDeviation } from '../domain/stockFlags.js';
import { usageVsForecast, type UsagePaceStatus } from '../domain/usageVsForecast.js';
import type { DemandOverrideRecord, PositionPairData, PositionSnapshot } from '../ports.js';

export interface PositionRow extends PositionResult {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  /** BR-51: chiều và % lệch khi có cờ USAGE_DEVIATION; null khi không có cờ. */
  usageDeviation: UsageDeviation | null;
  /** BR-37: Ngưỡng % so với nhịp ngày lịch của C (ABOVE = dùng nhanh hơn dự báo quá 10 điểm); null khi không có Ngưỡng %. Chỉ hiển thị. */
  usagePaceStatus: UsagePaceStatus | null;
  /** BR-81, BR-82: TO chờ xuất, chờ về và "sau xuất"; null khi không có TO chờ hoặc ngày chốt không phải mới nhất. Chỉ tham khảo. */
  pendingTransfer: PendingTransfer | null;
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

/** Phần của snapshot dùng để tính một cặp: cấu hình, đã nạp PO Pending chưa, dữ liệu cho cờ BR-49 → BR-51. */
export type PositionContext = Pick<PositionSnapshot, 'config' | 'poPendingLoaded' | 'stockFlags'>;

/** `isLatestSnapshot`: ngày chốt đang xem là ngày mới nhất đã nạp; ngày cũ không trả TO chờ (BR-81, AC-POS-01.99). */
export function buildPosition(snapshotDate: string, today: string, context: PositionContext, pair: PositionPairData, isLatestSnapshot: boolean): BuiltPosition {
  const { config, poPendingLoaded, stockFlags } = context;
  const demandOverride = pickDemandOverride(pair.demandOverrides, snapshotDate);
  const result = calculatePosition({
    snapshotDate,
    today,
    sohKg: pair.sohKg,
    forecastMonthKg: pair.forecastMonthKg,
    forecastVersionDate: pair.forecastVersionDate,
    forecastSource: pair.forecastSource,
    demandOverride,
    usage: actualUsage(snapshotDate, pair.wipIssueHistory),
    config,
    override: pair.override,
    supply: supplyOf(pair, poPendingLoaded),
  });
  // Ba cờ bản 3 (BR-49 → BR-51) tính ở domain/stockFlags.ts rồi nối vào cờ của calculatePosition; không cờ nào đổi mức (BR-10).
  const extra: DataWarning[] = [];
  if (isUnusedStock({ sohKg: pair.sohKg, history: pair.wipIssueHistory, snapshotDate, movementFirstDate: stockFlags.movementFirstDate, unusedStockDays: stockFlags.config.unusedStockDays })) {
    extra.push('UNUSED_STOCK');
  }
  if (isReorderNeeded(result.level, result.coverDoi, stockFlags.config.reorderCoverDays)) extra.push('REORDER_NEEDED');
  const deviation = usageDeviation({
    demandMonthKg: result.demandMonthKg,
    standardMonthDays: config.standardMonthDays,
    mtdUsageKg: result.mtdUsageKg,
    activeDays: result.activeDays,
    minActiveDays: config.minActiveDays,
    usageDeviationPct: stockFlags.config.usageDeviationPct,
  });
  if (deviation) extra.push('USAGE_DEVIATION');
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
      dataWarnings: [...result.dataWarnings, ...extra],
      usageDeviation: deviation,
      usagePaceStatus: usageVsForecast(result.mtdUsageKg, result.demandMonthKg, snapshotDate).status,
      pendingTransfer: isLatestSnapshot
        ? pendingTransferOf(
            { snapshotDate, hasStock: pair.sohKg !== null, availableKg: result.availableKg, dailyKg: result.dailyKgExact, thresholds: result.thresholds },
            pair.plannedTransfers,
          )
        : null,
    },
  };
}
