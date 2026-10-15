// Kết nối SQL Server bằng TypeORM (GV-02). Không khai entity, synchronize luôn false: schema do database/schema/*.sql quản lý,
// mọi thao tác dữ liệu đi qua ProcedureService (GV-03).
import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { APP_CONFIG, type AppConfig } from '../config/configuration.js';
import { DatabaseConnection } from './database-connection.js';
import { ProcedureService } from './procedure.service.js';

@Global()
@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const db = config.getOrThrow<AppConfig>(APP_CONFIG).database;
        return {
          type: 'mssql' as const,
          host: db.host || 'localhost',
          port: db.port,
          username: db.user,
          password: db.password,
          database: db.name,
          synchronize: false,
          migrationsRun: false,
          entities: [],
          manualInitialization: true,
          connectionTimeout: db.connectTimeoutMs,
          options: { encrypt: db.encrypt, trustServerCertificate: db.trustServerCertificate },
        };
      },
    }),
  ],
  providers: [DatabaseConnection, ProcedureService],
  exports: [DatabaseConnection, ProcedureService],
})
export class DatabaseModule {}
