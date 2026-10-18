// Lớp 3: tra lần nạp cũ cùng nội dung — gọi usp_Import_FindByChecksum (chỉ đọc).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { BatchType, ImportBatchLookup, PreviousImport } from '../ports.js';

@Injectable()
export class SqlImportBatchRepository implements ImportBatchLookup {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async findByChecksum(batchType: BatchType, checksum: string): Promise<PreviousImport | null> {
    const [row] = await this.procedures.query<{ batchId: number; importedAt: Date }>('usp_Import_FindByChecksum', {
      BatchType: { type: sql.NVarChar(12), value: batchType },
      FileChecksum: { type: sql.NVarChar(64), value: checksum },
    });
    // DATETIME2 lưu giờ UTC; driver mssql (useUTC mặc định) trả Date đúng mốc UTC.
    return row ? { batchId: row.batchId, importedAt: new Date(row.importedAt).toISOString() } : null;
  }
}
