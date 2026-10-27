// Lớp 3: danh sách cần mua qua usp_PurchaseNeed_List, _Upsert, _ChangeStatus (GV-03), tham số khai kiểu.
// Chỉ đổi cột SQL sang trường của ports.ts, ngày DATE sang 'YYYY-MM-DD'; không tính lượng thiếu, không kiểm trạng thái (domain, SP làm).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { NeedStatus } from '../domain/needRules.js';
import type { NeedListFilter, PurchaseNeedRecord, PurchaseNeedRepository, UpsertedNeed } from '../ports.js';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Cột DATE → 'YYYY-MM-DD'. Driver mssql chạy useUTC = true nên Date là nửa đêm UTC (database.module.ts). */
function sqlDate(v: unknown): string {
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v).slice(0, 10);
}

const instant = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));

export function toNeedRecord(r: Row): PurchaseNeedRecord {
  return {
    needId: Number(r.NeedID),
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: str(r.FactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    snapshotDate: sqlDate(r.SnapshotDate),
    shortageKg: Number(r.ShortageKg),
    needStatus: String(r.NeedStatus) as NeedStatus,
    createdByName: String(r.CreatedByName),
    createdAt: instant(r.CreatedAt),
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
export class SqlPurchaseNeedRepository implements PurchaseNeedRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  private async query(filter: Partial<NeedListFilter> & Pick<NeedListFilter, 'onlyUserId'>): Promise<{ items: PurchaseNeedRecord[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_PurchaseNeed_List', {
      NeedID: { type: sql.Int, value: filter.needId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      Status: { type: sql.NVarChar(10), value: filter.status ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort ?? 'createdAt' },
      SortDesc: { type: sql.Bit, value: (filter.order ?? 'desc') === 'desc' },
      Offset: { type: sql.Int, value: filter.offset ?? 0 },
      Limit: { type: sql.Int, value: filter.limit ?? null },
    });
    return {
      items: (rows ?? []).map((r) => toNeedRecord(r as Row)),
      totalItems: Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  list(filter: NeedListFilter) {
    return this.query(filter);
  }

  async findById(needId: number): Promise<PurchaseNeedRecord | null> {
    const { items } = await this.query({ needId, onlyUserId: null });
    return items[0] ?? null;
  }

  async upsert(factoryId: number, materialId: number, snapshotDate: string, shortageKg: number, actor: AuditActor): Promise<UpsertedNeed> {
    const rows = await this.procedures.query<{ NeedID: number; Created: boolean | number }>('usp_PurchaseNeed_Upsert', {
      FactoryID: { type: sql.Int, value: factoryId },
      MaterialID: { type: sql.Int, value: materialId },
      SnapshotDate: { type: sql.Date, value: snapshotDate },
      ShortageKg: { type: sql.Decimal(18, 0), value: shortageKg },
      ...actorParams(actor),
    });
    return { needId: Number(rows[0].NeedID), created: Boolean(rows[0].Created) };
  }

  async changeStatus(needId: number, status: string, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_PurchaseNeed_ChangeStatus', {
      NeedID: { type: sql.Int, value: needId },
      NewStatus: { type: sql.NVarChar(10), value: status },
      ...actorParams(actor),
    });
  }
}
