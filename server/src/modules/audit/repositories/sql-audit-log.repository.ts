// Lớp 3: xem nhật ký thao tác — chỉ gọi usp_Audit_List qua ProcedureService (GV-03). Không có lệnh ghi, sửa, xóa nhật ký.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { AuditLogEntry, AuditLogFilter, AuditLogRepository } from '../ports.js';

export interface AuditLogRow {
  AuditID: number | string;
  OccurredAt: Date;
  UserID: number | null;
  Username: string | null;
  Action: string;
  EntityType: string | null;
  EntityKey: string | null;
  Result: string;
  Detail: string | null;
  IpAddress: string | null;
}

export function toAuditLogEntry(row: AuditLogRow): AuditLogEntry {
  return {
    auditId: Number(row.AuditID),
    occurredAt: new Date(row.OccurredAt).toISOString(),
    userId: row.UserID,
    username: row.Username,
    action: row.Action,
    entityType: row.EntityType,
    entityKey: row.EntityKey,
    result: row.Result === 'FAILURE' ? 'FAILURE' : 'SUCCESS',
    detail: row.Detail,
    ipAddress: row.IpAddress,
  };
}

@Injectable()
export class SqlAuditLogRepository implements AuditLogRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(filter: AuditLogFilter): Promise<{ items: AuditLogEntry[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_Audit_List', {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      UserID: { type: sql.Int, value: filter.userId ?? null },
      Action: { type: sql.NVarChar(50), value: filter.action ?? null },
      EntityType: { type: sql.NVarChar(50), value: filter.entityType ?? null },
      Result: { type: sql.NVarChar(10), value: filter.result ?? null },
      FromUtc: { type: sql.DateTime2(0), value: filter.fromUtc ?? null },
      ToUtc: { type: sql.DateTime2(0), value: filter.toUtc ?? null },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    });
    const totalItems = Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0);
    return { items: ((rows ?? []) as unknown as AuditLogRow[]).map(toAuditLogEntry), totalItems };
  }
}
