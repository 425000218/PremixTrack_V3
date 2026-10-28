// Lớp 3: kiểm kết nối SQL Server qua dbo.usp_System_Health (Q-N02 (a): mọi câu SELECT đi qua SP). SP chỉ trả tên DB và mức
// tương thích thô; việc so với 150 làm ở GetHealthService. Lỗi trả về là lý do chung, không lộ host, login, câu SQL.
import { Inject, Injectable } from '@nestjs/common';
import { DatabaseConnection, DatabaseNotReadyError, errorCode, errorNumber } from '../../../database/database-connection.js';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { DatabaseHealth, HealthRepository } from '../ports.js';

/** SQL Server "Could not find stored procedure": SP chưa được tạo trên CSDL. */
const SQL_PROCEDURE_NOT_FOUND = 2812;

interface HealthRow {
  DbName: string;
  CompatibilityLevel: number;
}

@Injectable()
export class SqlHealthRepository implements HealthRepository {
  constructor(
    @Inject(ProcedureService) private readonly procedures: ProcedureService,
    @Inject(DatabaseConnection) private readonly db: DatabaseConnection,
  ) {}

  async checkDatabase(): Promise<DatabaseHealth> {
    const started = Date.now();
    try {
      const row = (await this.procedures.query<HealthRow>('usp_System_Health'))[0];
      return {
        status: 'UP',
        name: row?.DbName ?? this.db.databaseName,
        compatibilityLevel: row?.CompatibilityLevel,
        responseTimeMs: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof DatabaseNotReadyError) return { status: err.status, name: this.db.databaseName, reason: err.reason };
      const reason =
        errorNumber(err) === SQL_PROCEDURE_NOT_FOUND
          ? 'Chưa tạo stored procedure kiểm tra sức khỏe (chạy database/procedures/system)'
          : `Truy vấn kiểm tra lỗi (${errorCode(err)})`;
      return { status: 'DOWN', name: this.db.databaseName, reason };
    }
  }
}
