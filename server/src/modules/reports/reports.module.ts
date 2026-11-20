// Module Báo cáo (F10, Gói module M15): năm báo cáo chỉ đọc R1 → R5, quyền `report.view`, phạm vi nhà máy BR-75.
// Khung dùng chung (B1): domain kỳ báo cáo (reportPeriod), nhóm "Khác" (topSeries), khối chart (reportChart), DTO query chung,
// kiểm khoảng ngày (Q-128) và phạm vi (G5). Mỗi báo cáo (B2 → B6) thêm controller, service, repository của mình và đăng ký ở đây.
// Không module nào import `reports` (giữ DAG không vòng, M15 mục 10).
import { Module, type Provider } from '@nestjs/common';
import { ReportsInboundController } from './controllers/reports-inbound.controller.js';
import { INBOUND_SCHEDULE_REPOSITORY } from './ports.js';
import { SqlInboundScheduleRepository } from './repositories/sql-inbound-schedule.repository.js';
import { ListInboundScheduleService } from './services/list-inbound-schedule.service.js';

export const REPORT_SERVICES: Provider[] = [ListInboundScheduleService];
export const REPORT_CONTROLLERS = [ReportsInboundController];

@Module({
  controllers: REPORT_CONTROLLERS,
  providers: [{ provide: INBOUND_SCHEDULE_REPOSITORY, useClass: SqlInboundScheduleRepository }, ...REPORT_SERVICES],
})
export class ReportsModule {}
