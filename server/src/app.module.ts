import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module.js';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { MasterDataModule } from './modules/master-data/master-data.module.js';

@Module({
  imports: [AppConfigModule, CommonModule, DatabaseModule, AuthModule, MasterDataModule, HealthModule],
})
export class AppModule {}
