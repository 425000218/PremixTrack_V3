// Module Bảng điều khiển (F05, M05): chỉ đọc. Vị thế lấy từ PositionModule (không tính lại); lần nạp gần nhất qua usp_Import_GetLatest.
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { DashboardController } from './controllers/dashboard.controller.js';
import { DASHBOARD_REPOSITORY } from './ports.js';
import { SqlDashboardRepository } from './repositories/sql-dashboard.repository.js';
import { GetDashboardSummaryService } from './services/get-dashboard-summary.service.js';

export const DASHBOARD_SERVICES: Provider[] = [GetDashboardSummaryService];
export const DASHBOARD_CONTROLLERS = [DashboardController];

@Module({
  imports: [PositionModule],
  controllers: DASHBOARD_CONTROLLERS,
  providers: [{ provide: DASHBOARD_REPOSITORY, useClass: SqlDashboardRepository }, ...DASHBOARD_SERVICES],
})
export class DashboardModule {}
