import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CommonModule } from './common/common.module.js';
import { APP_CONFIG, loadConfig } from './config/configuration.js';
import { DatabaseModule } from './database/database.module.js';
import { HealthModule } from './modules/health/health.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // server/.env khi chạy trong thư mục server/; biến môi trường thật (deploy) được ưu tiên hơn file.
      envFilePath: ['.env'],
      load: [() => ({ [APP_CONFIG]: loadConfig(process.env) })],
    }),
    CommonModule,
    DatabaseModule,
    HealthModule,
  ],
})
export class AppModule {}
