// Lớp 3: lệnh khóa hàng qua usp_Block_List, usp_Block_Create, usp_Block_Release (GV-03), tham số khai kiểu.
// Chỉ đổi cột SQL sang trường của ports.ts và ngày DATE sang 'YYYY-MM-DD'; không kiểm BR-28a (SP làm, cùng transaction) và không tính trạng thái.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { BlockListFilter, BlockRecord, BlockRepository, BlockSummary, BlockSummaryFilter, NewBlockRecord } from '../ports.js';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Cột DATE → 'YYYY-MM-DD'. Driver mssql chạy useUTC = true nên Date là nửa đêm UTC (database.module.ts). */
function sqlDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
}

const instant = (v: unknown): string | null => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v));

export function toBlockRecord(r: Row): BlockRecord {
  return {
    blockId: Number(r.BlockID),
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: str(r.FactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    blockedKg: Number(r.BlockedQtyKg),
    reason: str(r.Reason),
    startDate: sqlDate(r.StartDate) ?? '',
    endDate: sqlDate(r.EndDate),
    createdByName: String(r.CreatedByName),
    createdAt: instant(r.CreatedAt) ?? '',
    releasedByName: str(r.ReleasedByName),
    releasedAt: instant(r.ReleasedAt),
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
export class SqlBlockRepository implements BlockRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  private async query(filter: Partial<BlockListFilter> & Pick<BlockListFilter, 'onlyUserId'>): Promise<{ items: BlockRecord[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_Block_List', {
      BlockID: { type: sql.Int, value: filter.blockId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      Status: { type: sql.NVarChar(10), value: filter.status ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort ?? 'startDate' },
      SortDesc: { type: sql.Bit, value: (filter.order ?? 'desc') === 'desc' },
      Offset: { type: sql.Int, value: filter.offset ?? 0 },
      Limit: { type: sql.Int, value: filter.limit ?? null },
    });
    return {
      items: (rows ?? []).map((r) => toBlockRecord(r as Row)),
      totalItems: Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  list(filter: BlockListFilter) {
    return this.query(filter);
  }

  async summary(filter: BlockSummaryFilter): Promise<BlockSummary> {
    const rows = await this.procedures.query<Row>('usp_Block_Summary', {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    });
    const r = rows[0] ?? {};
    return { activeCount: Number(r.ActiveCount ?? 0), activeKg: Number(r.ActiveKg ?? 0), releasedCount: Number(r.ReleasedCount ?? 0) };
  }

  async findById(blockId: number): Promise<BlockRecord | null> {
    const { items } = await this.query({ blockId, onlyUserId: null });
    return items[0] ?? null;
  }

  async create(block: NewBlockRecord, actor: AuditActor): Promise<number> {
    const rows = await this.procedures.query<{ BlockID: number }>('usp_Block_Create', {
      FactoryID: { type: sql.Int, value: block.factoryId },
      MaterialID: { type: sql.Int, value: block.materialId },
      BlockedQtyKg: { type: sql.Decimal(18, 0), value: block.blockedKg },
      Reason: { type: sql.NVarChar(250), value: block.reason },
      StartDate: { type: sql.Date, value: block.startDate },
      ...actorParams(actor),
    });
    return Number(rows[0]?.BlockID);
  }

  async release(blockId: number, endDate: string, note: string | null, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_Block_Release', {
      BlockID: { type: sql.Int, value: blockId },
      EndDate: { type: sql.Date, value: endDate },
      Note: { type: sql.NVarChar(250), value: note },
      ...actorParams(actor),
    });
  }
}
