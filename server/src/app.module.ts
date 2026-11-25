import { Module } from '@nestjs/common';
import { CommonModule } from './common/common.module.js';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { BlocksModule } from './modules/blocks/blocks.module.js';
import { DemandOverrideModule } from './modules/demand-override/demand-override.module.js';
import { DeliveryPlanModule } from './modules/delivery-plan/delivery-plan.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { DataFreshnessModule } from './modules/data-freshness/data-freshness.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { ImportModule } from './modules/import/import.module.js';
import { MasterDataModule } from './modules/master-data/master-data.module.js';
import { NavCountsModule } from './modules/nav-counts/nav-counts.module.js';
import { PositionModule } from './modules/position/position.module.js';
import { PurchaseRequestModule } from './modules/purchase-request/purchase-request.module.js';
import { ReportsModule } from './modules/reports/reports.module.js';
import { TransferModule } from './modules/transfer/transfer.module.js';
import { TransferRequestModule } from './modules/transfer-request/transfer-request.module.js';

@Module({
  imports: [AppConfigModule, CommonModule, DatabaseModule, AuthModule, AuditModule, MasterDataModule, ImportModule, TransferModule, PositionModule, DemandOverrideModule, BlocksModule, DeliveryPlanModule, PurchaseRequestModule, TransferRequestModule, ReportsModule, DashboardModule, DataFreshnessModule, NavCountsModule, HealthModule],
})
export class AppModule {}
