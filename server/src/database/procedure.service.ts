// Gọi stored procedure (GV-03): repository chỉ dùng lớp này, không viết câu SQL.
// Tham số luôn khai kiểu (rules: "khai kiểu tham số SQL"); ghi nhiều dòng dùng table-valued parameter (sql.Table).
// Duyệt từ Premix_GE (database/procedure.service.ts) và sửa: bản GE lấy pool của driver ngay cả khi có QueryRunner nên
// các SP "trong transaction" thực ra chạy ngoài transaction; bản này tạo Request trên chính đối tượng Transaction.
import { Inject, Injectable, Logger } from '@nestjs/common';
import sql, { type ConnectionPool, type IRecordSet, type ISqlType, type Transaction } from 'mssql';
import { timed } from '../common/http/server-timing.js';
import { DatabaseConnection } from './database-connection.js';

/** Một tham số SP: kiểu mssql + giá trị. TVP: `{ type: sql.TVP, value: table }`. */
export interface ProcParam {
  type: ISqlType | (() => ISqlType) | typeof sql.TVP;
  value: unknown;
}

export type ProcParams = Record<string, ProcParam>;

/** Mặt gọi SP, dùng chung cho gọi lẻ và trong transaction. */
export interface ProcedureExecutor {
  /** SP trả một tập kết quả. */
  query<T = Record<string, unknown>>(procedure: string, params?: ProcParams): Promise<T[]>;
  /** SP trả nhiều tập kết quả (ví dụ usp_Position_LoadSnapshot). */
  queryMulti(procedure: string, params?: ProcParams): Promise<IRecordSet<Record<string, unknown>>[]>;
  /** SP chỉ ghi; trả số dòng bị ảnh hưởng của từng câu. */
  execute(procedure: string, params?: ProcParams): Promise<number[]>;
}

const PROCEDURE_NAME = /^usp_[A-Za-z]+_[A-Za-z0-9]+$/;

/** Chỉ nhận tên dạng usp_<Module>_<HànhĐộng> (C4, chốt 15/10/2026); thêm schema dbo. để SQL Server không dò tìm. */
export function qualifyProcedure(name: string): string {
  if (!PROCEDURE_NAME.test(name)) throw new Error(`Tên stored procedure không đúng quy ước usp_<Module>_<HanhDong>: ${name}`);
  return `dbo.${name}`;
}

function buildExecutor(source: ConnectionPool | Transaction, logger: Logger): ProcedureExecutor {
  const run = async (procedure: string, params: ProcParams = {}) => {
    const qualified = qualifyProcedure(procedure);
    const request = new sql.Request(source as ConnectionPool);
    for (const [name, p] of Object.entries(params)) {
      request.input(name, p.type as ISqlType, p.value);
    }
    logger.debug(`EXEC ${qualified} (${Object.keys(params).length} tham số)`);
    // Mốc 'sql' của Server-Timing: tổng thời gian chờ SP trong request (chỉ ms, không tên SP hay tham số).
    return timed('sql', () => request.execute(qualified));
  };
  return {
    async query<T>(procedure: string, params?: ProcParams) {
      const result = await run(procedure, params);
      return (result.recordset ?? []) as unknown as T[];
    },
    async queryMulti(procedure: string, params?: ProcParams) {
      const result = await run(procedure, params);
      return (result.recordsets ?? []) as IRecordSet<Record<string, unknown>>[];
    },
    async execute(procedure: string, params?: ProcParams) {
      const result = await run(procedure, params);
      return result.rowsAffected;
    },
  };
}

@Injectable()
export class ProcedureService implements ProcedureExecutor {
  private readonly logger = new Logger('ProcedureService');

  constructor(@Inject(DatabaseConnection) private readonly db: DatabaseConnection) {}

  async query<T = Record<string, unknown>>(procedure: string, params?: ProcParams): Promise<T[]> {
    return buildExecutor(await this.db.pool(), this.logger).query<T>(procedure, params);
  }

  async queryMulti(procedure: string, params?: ProcParams) {
    return buildExecutor(await this.db.pool(), this.logger).queryMulti(procedure, params);
  }

  async execute(procedure: string, params?: ProcParams): Promise<number[]> {
    return buildExecutor(await this.db.pool(), this.logger).execute(procedure, params);
  }

  /**
   * Chạy nhiều SP trong MỘT transaction (ví dụ nạp bộ 5 file, đặc tả E.2 F03). Lỗi ở bất kỳ bước nào → rollback toàn bộ.
   * SP có transaction riêng bên trong vẫn đúng: SQL Server lồng @@TRANCOUNT, ROLLBACK trong CATCH của SP hủy cả khối.
   */
  async withTransaction<T>(work: (tx: ProcedureExecutor) => Promise<T>): Promise<T> {
    const transaction = new sql.Transaction(await this.db.pool());
    await transaction.begin();
    try {
      const result = await work(buildExecutor(transaction, this.logger));
      await transaction.commit();
      return result;
    } catch (err) {
      // SP đã ROLLBACK trong CATCH thì transaction phía driver đã hủy; bỏ qua lỗi rollback lần hai.
      await transaction.rollback().catch(() => undefined);
      throw err;
    }
  }
}
