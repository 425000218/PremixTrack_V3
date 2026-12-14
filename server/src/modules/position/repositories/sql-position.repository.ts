// Lớp 3: đọc dữ liệu thô của vị thế qua usp_Position_ListSnapshotDates và usp_Position_LoadSnapshot (GV-03), tham số khai kiểu.
// Chỉ ghép các tập kết quả theo cặp (nhà máy, NL) và đổi cột SQL sang trường của ports.ts; không cộng dồn, không tính DOI hay mức.
// Dự báo của cặp chọn bằng domain/forecastSelection.ts (BR-55) từ 3 tập thô (13 → 15); tập 16 là tổng đề nghị điều chuyển SENT đến cặp, không chọn trong SQL;
// tập 17 là TO Created có ngày xuất dự kiến (BR-69), mỗi dòng gắn vào cặp nhà máy cho và cặp nhà máy nhận. Ngày về P + L tính ở domain/projectStock.ts (G3).
// Mã nhà máy bên kia của TO lấy từ usp_Factory_List: tập 2 chỉ có nhà máy trong phạm vi người xem (AC-POS-01.103: chỉ lộ mã).
// Thứ tự 17 tập kết quả khớp phần đầu file database/procedures/position/usp_Position_LoadSnapshot.sql.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { SystemConfig } from '../../master-data/domain/thresholds.js';
import { selectForecast } from '../domain/forecastSelection.js';
import {
  type DemandOverrideRecord,
  type LastSupplier,
  type PlannedTransferRecord,
  type PositionPairData,
  type PositionRepository,
  type PositionSnapshot,
  type PositionSnapshotFilter,
} from '../ports.js';

type Row = Record<string, unknown>;

const pairKey = (factoryId: unknown, materialId: unknown) => `${Number(factoryId)}|${Number(materialId)}`;
const num = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Cột DATE → 'YYYY-MM-DD'. Driver mssql chạy useUTC = true nên Date là nửa đêm UTC (database.module.ts). */
export function sqlDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
}

const requiredDate = (v: unknown): string => sqlDate(v) ?? '';

function groupBy<T>(rows: Row[], map: (r: Row) => T): Map<string, T[]> {
  const out = new Map<string, T[]>();
  for (const r of rows) {
    const k = pairKey(r.FactoryID, r.MaterialID);
    const list = out.get(k) ?? [];
    list.push(map(r));
    out.set(k, list);
  }
  return out;
}

function toConfig(row: Row | undefined): SystemConfig {
  if (!row) throw new Error('Thiếu dòng cấu hình cfg_System');
  return {
    standardMonthDays: Number(row.StandardMonthDays),
    criticalDays: Number(row.CriticalDays),
    warningDays: Number(row.WarningDays),
    overstockDays: Number(row.OverstockDays),
    overstockDaysLowUsage: Number(row.OverstockDaysLowUsage),
    lowUsageKgPerMonth: Number(row.LowUsageKgPerMonth),
    minActiveDays: Number(row.MinActiveDays),
    actualWindowDays: Number(row.ActualWindowDays),
    poLateMonths: Number(row.PoLateMonths),
    poAgeReference: row.PoAgeReference as SystemConfig['poAgeReference'],
    deliveryDays: Number(row.DeliveryDays),
    bulkDeliveryKg: Number(row.BulkDeliveryKg),
  };
}

/**
 * Ghép 17 tập kết quả của usp_Position_LoadSnapshot thành snapshot (hàm thuần, test không cần CSDL). `snapshotDate` = ngày chốt C.
 * `transferLeadDays` = L hiện hành của cfg_System (Q-117 c) và `factoryCodes` (FactoryID → mã), chỉ dùng cho dòng tập 17.
 */
export function toSnapshot(sets: Row[][], snapshotDate: string, transferLeadDays = 0, factoryCodes: ReadonlyMap<number, string> = new Map()): PositionSnapshot {
  const [config, pairs, movement, overrides, blocks, transit, poLines, receipts, poBatch, plans, suppliers, movementCoverage, fcVersions, fcRows, fcSelections, transferInbound, plannedTransfers] = sets;

  const forecastVersions = (fcVersions ?? []).map((r) => ({ factoryId: Number(r.FactoryID), versionDate: requiredDate(r.VersionDate) }));
  const forecastRows = (fcRows ?? []).map((r) => ({
    factoryId: Number(r.FactoryID),
    materialId: Number(r.MaterialID),
    versionDate: requiredDate(r.VersionDate),
    qtyKg: Number(r.ForecastQtyKg),
  }));
  const forecastSelections = (fcSelections ?? []).map((r) => ({
    selectionId: Number(r.SelectionID),
    factoryId: Number(r.FactoryID),
    versionDate: sqlDate(r.VersionDate),
    effectiveDate: requiredDate(r.EffectiveDate),
  }));

  const history = groupBy(movement ?? [], (r) => ({ snapshotDate: requiredDate(r.SnapshotDate), wipIssueMtdKg: Number(r.WipIssueQtyKg) }));
  const overrideLines = groupBy<DemandOverrideRecord>(overrides ?? [], (r) => ({
    overrideId: Number(r.OverrideID),
    periodMonth: requiredDate(r.PeriodMonth),
    effectiveDate: requiredDate(r.EffectiveDate),
    demandKg: num(r.DemandQtyKg),
    reason: String(r.Reason),
    createdBy: String(r.CreatedByName),
    createdAt: r.CreatedAt instanceof Date ? r.CreatedAt.toISOString() : String(r.CreatedAt),
  }));
  const blockLines = groupBy(blocks ?? [], (r) => ({
    blockId: Number(r.BlockID),
    blockedKg: Number(r.BlockedQtyKg),
    reason: str(r.Reason),
    startDate: requiredDate(r.StartDate),
    endDate: sqlDate(r.EndDate),
  }));
  const transitLines = groupBy(transit ?? [], (r) => ({
    transferNumber: String(r.TransferNumber),
    fromFactoryCode: String(r.FromFactoryCode),
    status: String(r.TransferStatus),
    shippedDate: sqlDate(r.ShippedDate),
    shippedKg: Number(r.ShippedQtyKg),
  }));
  const orderLines = groupBy(poLines ?? [], (r) => ({
    poNumber: String(r.PONumber),
    remainingKg: Number(r.RemainingQtyKg),
    createdDate: sqlDate(r.CreatedDate),
    supplierId: Number(r.SupplierID),
    supplierCode: String(r.SupplierCode),
    supplierName: String(r.SupplierName),
    lineStatus: str(r.LineStatus),
  }));
  const receiptLines = groupBy(receipts ?? [], (r) => ({
    receiptNumber: String(r.ReceiptNumber),
    poNumber: String(r.PONumber),
    inventoryDate: requiredDate(r.InventoryDate),
    receivedKg: Number(r.ReceivedQtyKg),
  }));
  const planLines = groupBy(plans ?? [], (r) => ({
    planDate: requiredDate(r.PlanDate),
    poNumber: str(r.PONumber),
    supplierId: num(r.SupplierID),
    plannedKg: Number(r.PlannedQtyKg),
  }));
  // Tập 16 (BR-62): tổng đề nghị điều chuyển SENT đến từng cặp; SP đã cộng, ở đây chỉ chuyển sang map.
  const inboundKg = new Map<string, number>();
  for (const r of transferInbound ?? []) inboundKg.set(pairKey(r.FactoryID, r.MaterialID), Number(r.SentQtyKg));
  // Tập 17 (BR-69): một TO thuộc về hai cặp, cặp nhà máy cho (OUT) và cặp nhà máy nhận (IN).
  const plannedLines = new Map<string, PlannedTransferRecord[]>();
  const addPlanned = (factoryId: unknown, r: Row, direction: PlannedTransferRecord['direction']) => {
    const k = pairKey(factoryId, r.MaterialID);
    const other = Number(direction === 'OUT' ? r.ToFactoryID : r.FromFactoryID);
    const line: PlannedTransferRecord = { transferNumber: String(r.TransferNumber), direction, plannedShipDate: requiredDate(r.PlannedShipDate), qtyKg: Number(r.TransferQtyKg), leadDays: transferLeadDays, otherFactoryCode: factoryCodes.get(other) ?? '' };
    plannedLines.set(k, [...(plannedLines.get(k) ?? []), line]);
  };
  for (const r of plannedTransfers ?? []) {
    addPlanned(r.FromFactoryID, r, 'OUT');
    addPlanned(r.ToFactoryID, r, 'IN');
  }
  const lastSuppliers = new Map<string, LastSupplier>();
  for (const r of suppliers ?? []) {
    lastSuppliers.set(pairKey(r.FactoryID, r.MaterialID), {
      supplierId: Number(r.SupplierID),
      supplierCode: String(r.SupplierCode),
      supplierName: String(r.SupplierName),
      supplierShortName: str(r.SupplierShortName),
      leadTimeDays: num(r.LeadTimeDays),
    });
  }

  return {
    config: toConfig(config?.[0]),
    stockFlags: {
      config: {
        unusedStockDays: Number(config?.[0]?.UnusedStockDays),
        reorderCoverDays: Number(config?.[0]?.ReorderCoverDays),
        usageDeviationPct: Number(config?.[0]?.UsageDeviationPct),
      },
      movementFirstDate: sqlDate(movementCoverage?.[0]?.MovementFirstDate),
    },
    poPendingLoaded: Number(poBatch?.[0]?.PoBatchCount ?? 0) > 0,
    pairs: (pairs ?? []).map((p): PositionPairData => {
      const k = pairKey(p.FactoryID, p.MaterialID);
      const forecast = selectForecast(Number(p.FactoryID), Number(p.MaterialID), snapshotDate, forecastVersions, forecastRows, forecastSelections);
      return {
        factoryId: Number(p.FactoryID),
        factoryCode: String(p.FactoryCode),
        factoryName: str(p.FactoryName),
        materialId: Number(p.MaterialID),
        materialCode: String(p.MaterialCode),
        materialName: String(p.MaterialName),
        category: String(p.Category),
        materialGroup: String(p.MaterialGroup),
        bagKg: num(p.BagKg),
        sohKg: num(p.SohQtyKg),
        forecastMonthKg: forecast.qtyKg,
        forecastVersionDate: forecast.versionDate,
        forecastSource: forecast.source,
        demandOverrides: overrideLines.get(k) ?? [],
        override: Number(p.HasThreshold) === 1 ? { warningDays: num(p.OverrideWarningDays), overstockDays: num(p.OverrideOverstockDays) } : null,
        safetyDays: num(p.SafetyDays),
        delivery: { deliveryDays: num(p.PairDeliveryDays), deliveryQtyKg: num(p.PairDeliveryQtyKg) },
        wipIssueHistory: history.get(k) ?? [],
        blocks: blockLines.get(k) ?? [],
        transit: transitLines.get(k) ?? [],
        purchaseOrders: orderLines.get(k) ?? [],
        receiptsAfter: receiptLines.get(k) ?? [],
        deliveryPlans: planLines.get(k) ?? [],
        lastSupplier: lastSuppliers.get(k) ?? null,
        transferInboundKg: inboundKg.get(k) ?? 0,
        plannedTransfers: plannedLines.get(k) ?? [],
      };
    }),
  };
}

@Injectable()
export class SqlPositionRepository implements PositionRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async listSnapshotDates(): Promise<string[]> {
    const rows = await this.procedures.query<{ SnapshotDate: Date | string }>('usp_Position_ListSnapshotDates');
    return rows.map((r) => requiredDate(r.SnapshotDate));
  }

  async loadSnapshot(snapshotDate: string, filter: PositionSnapshotFilter): Promise<PositionSnapshot> {
    const params: ProcParams = {
      SnapshotDate: { type: sql.Date, value: snapshotDate },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    };
    const sets = (await this.procedures.queryMulti('usp_Position_LoadSnapshot', params)) as unknown as Row[][];
    // Tập 1 của SP không có TransferLeadDays và SP đã chốt ở T2: đọc riêng, chỉ khi thật sự có TO Created cần tính ngày về.
    const hasPlanned = (sets[16]?.length ?? 0) > 0;
    if (!hasPlanned) return toSnapshot(sets, snapshotDate);
    const [config, factories] = await Promise.all([
      this.procedures.query<{ TransferLeadDays: number }>('usp_Config_Get'),
      this.procedures.queryMulti('usp_Factory_List', { OnlyUserID: { type: sql.Int, value: null } }),
    ]);
    const factoryCodes = new Map(((factories[1] ?? []) as unknown as Row[]).map((r) => [Number(r.FactoryID), String(r.FactoryCode)] as const));
    return toSnapshot(sets, snapshotDate, Number(config[0]?.TransferLeadDays ?? 0), factoryCodes);
  }
}
