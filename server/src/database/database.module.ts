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
          // useUTC: true là BẮT BUỘC. TypeORM tự đặt useUTC = false khi không thấy giá trị thật; khi đó driver dựng Date theo giờ
          // máy (UTC+7) nên cột DATE trả về 17:00 UTC của ngày hôm trước và `toISOString()` ra lệch một ngày, DATETIME2 (UTC) lệch 7 giờ.
          // Mọi repository (dateOnly, instant) đều giả định useUTC = true; test:db dùng kết nối riêng nên không tự bắt được lỗi này.
          options: { encrypt: db.encrypt, trustServerCertificate: db.trustServerCertificate, useUTC: true },
        };
      },
    }),
  ],
  providers: [DatabaseConnection, ProcedureService],
  exports: [DatabaseConnection, ProcedureService],
})
export class DatabaseModule {}
