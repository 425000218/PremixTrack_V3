// Quản lý kết nối SQL Server qua TypeORM (GV-02: synchronize false, schema do script SQL quản lý).
// Kết nối mở muộn (manualInitialization): server vẫn chạy được khi CSDL chưa cấu hình hoặc chưa tạo, để
// /api/v1/health báo NOT_RUN thay vì sập lúc khởi động. Lỗi kết nối không lộ host, login ra ngoài.
import { Inject, Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectDataSource } from '@nestjs/typeorm';
import type { ConnectionPool } from 'mssql';
import { DataSource } from 'typeorm';
import { APP_CONFIG, type AppConfig, type DatabaseConfig } from '../config/configuration.js';

/** SQL Server báo "Cannot open database … requested by the login": DB chưa tạo hoặc login chưa được map vào DB. */
const SQL_CANNOT_OPEN_DATABASE = 4060;

export type DatabaseStatus = 'UP' | 'DOWN' | 'NOT_RUN';

export interface DatabaseProbe {
  status: DatabaseStatus;
  name: string;
  compatibilityLevel?: number;
  responseTimeMs?: number;
  /** Lý do khi không UP; không chứa host, login, mật khẩu. */
  reason?: string;
}

export class DatabaseNotReadyError extends Error {
  constructor(
    readonly status: Exclude<DatabaseStatus, 'UP'>,
    readonly reason: string,
  ) {
    super(reason);
    this.name = 'DatabaseNotReadyError';
  }
}

function errorNumber(err: unknown): number | undefined {
  const e = err as { number?: unknown; originalError?: { number?: unknown; info?: { number?: unknown } } };
  const n = e?.number ?? e?.originalError?.number ?? e?.originalError?.info?.number;
  return typeof n === 'number' ? n : undefined;
}

function errorCode(err: unknown): string {
  const code = (err as { code?: unknown })?.code;
  return typeof code === 'string' ? code : 'UNKNOWN';
}

@Injectable()
export class DatabaseConnection implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Database');
  private readonly config: DatabaseConfig;
  private connecting?: Promise<void>;

  constructor(
    @InjectDataSource() private readonly dataSource: DataSource,
    @Inject(ConfigService) config: ConfigService,
  ) {
    this.config = config.getOrThrow<AppConfig>(APP_CONFIG).database;
  }

  get databaseName(): string {
    return this.config.name;
  }

  async onApplicationBootstrap(): Promise<void> {
    if (!this.config.configured) {
      this.logger.warn('Chưa cấu hình CSDL (DB_HOST, DB_USER, DB_PASSWORD) — health báo NOT_RUN');
      return;
    }
    try {
      await this.ensureConnected();
      this.logger.log(`Đã kết nối database ${this.config.name}`);
    } catch (err) {
      const e = err instanceof DatabaseNotReadyError ? err.reason : String(err);
      this.logger.warn(`Chưa kết nối được CSDL lúc khởi động: ${e}`);
    }
  }

  async onApplicationShutdown(): Promise<void> {
    if (this.dataSource.isInitialized) await this.dataSource.destroy();
  }

  /** Mở kết nối nếu chưa mở (một lần cho nhiều request đồng thời). Ném DatabaseNotReadyError khi không được. */
  async ensureConnected(): Promise<void> {
    if (this.dataSource.isInitialized) return;
    if (!this.config.configured) throw new DatabaseNotReadyError('NOT_RUN', 'Chưa cấu hình kết nối CSDL (server/.env)');
    this.connecting ??= this.dataSource
      .initialize()
      .then(() => undefined)
      .catch((err: unknown) => {
        if (errorNumber(err) === SQL_CANNOT_OPEN_DATABASE) {
          throw new DatabaseNotReadyError('NOT_RUN', `Database ${this.config.name} chưa được tạo hoặc login chưa có quyền vào`);
        }
        throw new DatabaseNotReadyError('DOWN', `Không kết nối được SQL Server (${errorCode(err)})`);
      })
      .finally(() => {
        this.connecting = undefined;
      });
    await this.connecting;
  }

  /** Pool của driver mssql mà TypeORM đang giữ; ProcedureService gọi stored procedure qua pool này. */
  async pool(): Promise<ConnectionPool> {
    await this.ensureConnected();
    return (this.dataSource.driver as unknown as { master: ConnectionPool }).master;
  }

  /** Kiểm kết nối cho /health: tên DB và mức tương thích (G10: phải là 150). Không đọc dữ liệu nghiệp vụ. */
  async probe(): Promise<DatabaseProbe> {
    const started = Date.now();
    try {
      const pool = await this.pool();
      const result = await pool
        .request()
        .query<{ name: string; compatibilityLevel: number }>(
          'SELECT DB_NAME() AS name, CAST(compatibility_level AS INT) AS compatibilityLevel FROM sys.databases WHERE database_id = DB_ID()',
        );
      const row = result.recordset[0];
      return {
        status: 'UP',
        name: row?.name ?? this.config.name,
        compatibilityLevel: row?.compatibilityLevel,
        responseTimeMs: Date.now() - started,
      };
    } catch (err) {
      if (err instanceof DatabaseNotReadyError) return { status: err.status, name: this.config.name, reason: err.reason };
      return { status: 'DOWN', name: this.config.name, reason: `Truy vấn kiểm tra lỗi (${errorCode(err)})` };
    }
  }
}
