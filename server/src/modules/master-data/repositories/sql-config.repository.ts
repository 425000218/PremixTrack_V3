// Lớp 3: cấu hình chung và ngưỡng theo cặp qua usp_Config_*, usp_Threshold_* (GV-03), tham số khai kiểu.
// Chỉ đổi cột SQL sang trường của ports.ts. Quy tắc (thứ tự ngưỡng, BR-12b) do Service truyền xuống dưới dạng `guard`; repository chỉ
// bảo đảm guard chạy TRONG transaction đang giữ khóa dòng cfg_System, nên ghi đè ngưỡng và đổi cấu hình không chạy xen nhau.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcedureExecutor, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { SystemConfigUpdate } from '../domain/fullSystemConfig.js';
import type { PoAgeReference } from '../domain/thresholds.js';
import type {
  ConfigRepository,
  SystemConfigRecord,
  ThresholdListFilter,
  ThresholdRecord,
  ThresholdValues,
} from '../ports.js';

type Row = Record<string, unknown>;

const num = (v: unknown): number => Number(v);
const numOrNull = (v: unknown): number | null => (v === null || v === undefined ? null : Number(v));
const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));
const instant = (v: unknown): string | null => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v));

export function toSystemConfigRecord(r: Row): SystemConfigRecord {
  return {
    standardMonthDays: num(r.StandardMonthDays),
    criticalDays: num(r.CriticalDays),
    warningDays: num(r.WarningDays),
    overstockDays: num(r.OverstockDays),
    overstockDaysLowUsage: num(r.OverstockDaysLowUsage),
    lowUsageKgPerMonth: num(r.LowUsageKgPerMonth),
    minActiveDays: num(r.MinActiveDays),
    actualWindowDays: num(r.ActualWindowDays),
    poLateMonths: num(r.PoLateMonths),
    poAgeReference: String(r.PoAgeReference) as PoAgeReference,
    deliveryDays: num(r.DeliveryDays),
    bulkDeliveryKg: num(r.BulkDeliveryKg),
    unusedStockDays: num(r.UnusedStockDays),
    reorderCoverDays: num(r.ReorderCoverDays),
    usageDeviationPct: num(r.UsageDeviationPct),
    staleDataDays: num(r.StaleDataDays),
    transitAlertDays: num(r.TransitAlertDays),
    transferLeadDays: num(r.TransferLeadDays),
    updatedByName: str(r.UpdatedByName),
    updatedAt: instant(r.UpdatedAt),
  };
}

export function toThresholdRecord(r: Row): ThresholdRecord {
  return {
    thresholdId: num(r.ThresholdID),
    factoryId: num(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: str(r.FactoryName),
    materialId: num(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    warningDays: numOrNull(r.WarningDays),
    overstockDays: numOrNull(r.OverstockDays),
    safetyDays: numOrNull(r.SafetyDays),
    deliveryDays: numOrNull(r.DeliveryDays),
    deliveryQtyKg: numOrNull(r.DeliveryQtyKg),
    note: str(r.Note),
    updatedByName: str(r.UpdatedByName),
    updatedAt: instant(r.UpdatedAt),
  };
}

export function actorParams(actor: AuditActor): ProcParams {
  return {
    ActorUserID: { type: sql.Int, value: actor.userId },
    ActorUsername: { type: sql.NVarChar(50), value: actor.username.slice(0, 50) },
    IpAddress: { type: sql.NVarChar(45), value: actor.ipAddress?.slice(0, 45) ?? null },
  };
}

/** Tham số của usp_Config_Update: đủ 18 tham số (transferLeadDays vắng → NULL = SP giữ nguyên); mỗi kiểu khai riêng cho từng cột (mssql ghi tên cột vào đối tượng kiểu). */
export function configParams(c: SystemConfigUpdate): ProcParams {
  return {
    StandardMonthDays: { type: sql.SmallInt, value: c.standardMonthDays },
    CriticalDays: { type: sql.Decimal(6, 1), value: c.criticalDays },
    WarningDays: { type: sql.Decimal(6, 1), value: c.warningDays },
    OverstockDays: { type: sql.Decimal(6, 1), value: c.overstockDays },
    OverstockDaysLowUsage: { type: sql.Decimal(6, 1), value: c.overstockDaysLowUsage },
    LowUsageKgPerMonth: { type: sql.Decimal(18, 0), value: c.lowUsageKgPerMonth },
    MinActiveDays: { type: sql.TinyInt, value: c.minActiveDays },
    ActualWindowDays: { type: sql.TinyInt, value: c.actualWindowDays },
    PoLateMonths: { type: sql.TinyInt, value: c.poLateMonths },
    PoAgeReference: { type: sql.NVarChar(10), value: c.poAgeReference },
    DeliveryDays: { type: sql.Decimal(6, 1), value: c.deliveryDays },
    BulkDeliveryKg: { type: sql.Decimal(18, 0), value: c.bulkDeliveryKg },
    UnusedStockDays: { type: sql.SmallInt, value: c.unusedStockDays },
    ReorderCoverDays: { type: sql.Decimal(6, 1), value: c.reorderCoverDays },
    UsageDeviationPct: { type: sql.Decimal(5, 1), value: c.usageDeviationPct },
    StaleDataDays: { type: sql.SmallInt, value: c.staleDataDays },
    TransitAlertDays: { type: sql.SmallInt, value: c.transitAlertDays },
    TransferLeadDays: { type: sql.TinyInt, value: c.transferLeadDays ?? null },
  };
}

export function thresholdParams(factoryId: number, materialId: number, v: ThresholdValues): ProcParams {
  return {
    FactoryID: { type: sql.Int, value: factoryId },
    MaterialID: { type: sql.Int, value: materialId },
    WarningDays: { type: sql.Decimal(6, 1), value: v.warningDays },
    OverstockDays: { type: sql.Decimal(6, 1), value: v.overstockDays },
    SafetyDays: { type: sql.Decimal(6, 1), value: v.safetyDays },
    DeliveryDays: { type: sql.Decimal(6, 1), value: v.deliveryDays },
    DeliveryQtyKg: { type: sql.Decimal(18, 0), value: v.deliveryQtyKg },
    Note: { type: sql.NVarChar(250), value: v.note },
  };
}

const forUpdate = (value: boolean): ProcParams => ({ ForUpdate: { type: sql.Bit, value } });

async function readConfig(exec: ProcedureExecutor, lock: boolean): Promise<SystemConfigRecord> {
  const rows = await exec.query<Row>('usp_Config_Get', forUpdate(lock));
  if (!rows[0]) throw new Error('Không có dòng cấu hình chung (cfg_System ConfigID = 1)');
  return toSystemConfigRecord(rows[0]);
}

async function readThresholds(exec: ProcedureExecutor, filter: ThresholdListFilter): Promise<{ items: ThresholdRecord[]; totalItems: number }> {
  const [totalSet, rows] = await exec.queryMulti('usp_Threshold_List', {
    Search: { type: sql.NVarChar(100), value: filter.search ?? null },
    FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
    MaterialID: { type: sql.Int, value: filter.materialId ?? null },
    OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    SortColumn: { type: sql.NVarChar(20), value: filter.sort },
    SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
    Offset: { type: sql.Int, value: filter.offset },
    Limit: { type: sql.Int, value: filter.limit },
  });
  return {
    items: (rows ?? []).map((r) => toThresholdRecord(r as Row)),
    totalItems: Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
  };
}

@Injectable()
export class SqlConfigRepository implements ConfigRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  getSystemConfig(): Promise<SystemConfigRecord> {
    return readConfig(this.procedures, false);
  }

  listThresholds(filter: ThresholdListFilter) {
    return readThresholds(this.procedures, filter);
  }

  async updateSystemConfig(
    next: Parameters<ConfigRepository['updateSystemConfig']>[0],
    actor: AuditActor,
    guard: Parameters<ConfigRepository['updateSystemConfig']>[2],
  ): Promise<void> {
    await this.procedures.withTransaction(async (tx) => {
      const current = await readConfig(tx, true);
      // MỌI ngưỡng ghi đè, không giới hạn phạm vi nhà máy: BR-12b xét cả những cặp người sửa không quản lý.
      const { items } = await readThresholds(tx, { onlyUserId: null, sort: 'factoryCode', order: 'asc', offset: 0, limit: null });
      guard(current, items);
      await tx.query('usp_Config_Update', { ...configParams(next), ...actorParams(actor) });
    });
  }

  async upsertThreshold(
    factoryId: number,
    materialId: number,
    values: ThresholdValues,
    actor: AuditActor,
    guard: (current: SystemConfigRecord) => void,
  ): Promise<number> {
    return this.procedures.withTransaction(async (tx) => {
      guard(await readConfig(tx, true));
      const rows = await tx.query<{ ThresholdID: number }>('usp_Threshold_Upsert', {
        ...thresholdParams(factoryId, materialId, values),
        ...actorParams(actor),
      });
      return Number(rows[0]?.ThresholdID);
    });
  }

  async deleteThreshold(factoryId: number, materialId: number, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_Threshold_Delete', {
      FactoryID: { type: sql.Int, value: factoryId },
      MaterialID: { type: sql.Int, value: materialId },
      ...actorParams(actor),
    });
  }
}
