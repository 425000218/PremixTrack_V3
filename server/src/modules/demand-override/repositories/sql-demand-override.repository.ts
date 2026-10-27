// Lớp 3: nhu cầu sửa tay qua usp_DemandOverride_List, _History, _Create (GV-03), tham số khai kiểu.
// Chỉ đổi cột SQL sang trường của ports.ts và ngày DATE sang 'YYYY-MM-DD'; không chọn dòng đang áp dụng, không kiểm quy tắc tháng.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type {
  DemandOverrideHistoryData,
  DemandOverrideListFilter,
  DemandOverrideListRow,
  DemandOverrideRepository,
  DemandOverrideRow,
  NewOverrideRecord,
} from '../ports.js';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Cột DATE → 'YYYY-MM-DD'. Driver mssql chạy useUTC = true nên Date là nửa đêm UTC (database.module.ts). */
function sqlDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
}

const instant = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v ?? ''));

export function toOverrideRow(r: Row): DemandOverrideRow {
  return {
    overrideId: Number(r.OverrideID),
    factoryId: Number(r.FactoryID),
    materialId: Number(r.MaterialID),
    periodMonth: sqlDate(r.PeriodMonth) ?? '',
    effectiveDate: sqlDate(r.EffectiveDate) ?? '',
    demandKg: r.DemandQtyKg === null || r.DemandQtyKg === undefined ? null : Number(r.DemandQtyKg),
    reason: String(r.Reason),
    createdByName: String(r.CreatedByName),
    createdAt: instant(r.CreatedAt),
  };
}

export function toListRow(r: Row): DemandOverrideListRow {
  return {
    ...toOverrideRow(r),
    factoryCode: String(r.FactoryCode),
    factoryName: str(r.FactoryName),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
  };
}

function actorParams(actor: AuditActor): ProcParams {
  return {
    ActorUserID: { type: sql.Int, value: actor.userId },
    ActorUsername: { type: sql.NVarChar(50), value: actor.username.slice(0, 50) },
    IpAddress: { type: sql.NVarChar(45), value: actor.ipAddress?.slice(0, 45) ?? null },
  };
}

@Injectable()
export class SqlDemandOverrideRepository implements DemandOverrideRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(filter: DemandOverrideListFilter): Promise<{ items: DemandOverrideListRow[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_DemandOverride_List', {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      PeriodMonth: { type: sql.Date, value: filter.periodMonth ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    });
    return {
      items: (rows ?? []).map((r) => toListRow(r as Row)),
      totalItems: Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  async history(factoryId: number, materialId: number, onlyUserId: number | null, periodMonth?: string): Promise<DemandOverrideHistoryData> {
    const [context, rows] = await this.procedures.queryMulti('usp_DemandOverride_History', {
      FactoryID: { type: sql.Int, value: factoryId },
      MaterialID: { type: sql.Int, value: materialId },
      PeriodMonth: { type: sql.Date, value: periodMonth ?? null },
      OnlyUserID: { type: sql.Int, value: onlyUserId },
    });
    return {
      latestSnapshotDate: sqlDate((context?.[0] as Row | undefined)?.LatestSnapshotDate),
      rows: (rows ?? []).map((r) => toOverrideRow(r as Row)),
    };
  }

  async create(record: NewOverrideRecord, actor: AuditActor): Promise<number> {
    const rows = await this.procedures.query<{ OverrideID: number | string }>('usp_DemandOverride_Create', {
      FactoryID: { type: sql.Int, value: record.factoryId },
      MaterialID: { type: sql.Int, value: record.materialId },
      PeriodMonth: { type: sql.Date, value: record.periodMonth },
      EffectiveDate: { type: sql.Date, value: record.effectiveDate },
      DemandQtyKg: { type: sql.Decimal(18, 0), value: record.demandKg },
      Reason: { type: sql.NVarChar(250), value: record.reason },
      ...actorParams(actor),
    });
    return Number(rows[0]?.OverrideID);
  }
}
