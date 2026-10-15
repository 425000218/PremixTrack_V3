// Lớp Repository của nhật ký thao tác: EXEC dbo.usp_Audit_Write (chỉ thêm dòng vào sys_Audit_Log).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../database/procedure.service.js';
import type { AuditEntry, AuditWriter } from './audit-writer.js';

/** Cắt chuỗi cho vừa cột (NVARCHAR(n)); null giữ null. */
export function fit(value: string | null | undefined, max: number): string | null {
  return value === null || value === undefined ? null : value.slice(0, max);
}

@Injectable()
export class SqlAuditWriter implements AuditWriter {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async write(entry: AuditEntry): Promise<void> {
    await this.procedures.execute('usp_Audit_Write', {
      UserID: { type: sql.Int, value: entry.userId },
      Username: { type: sql.NVarChar(50), value: fit(entry.username, 50) },
      Action: { type: sql.NVarChar(50), value: entry.action },
      EntityType: { type: sql.NVarChar(50), value: fit(entry.entityType, 50) },
      EntityKey: { type: sql.NVarChar(100), value: fit(entry.entityKey, 100) },
      Result: { type: sql.NVarChar(10), value: entry.result },
      Detail: { type: sql.NVarChar(1000), value: fit(entry.detail, 1000) },
      IpAddress: { type: sql.NVarChar(45), value: fit(entry.ipAddress, 45) },
    });
  }
}
