// Module Báo cáo (F10, Gói module M15): năm báo cáo chỉ đọc R1 → R5, quyền `report.view`, phạm vi nhà máy BR-75.
// Khung dùng chung (B1): domain kỳ báo cáo (reportPeriod), nhóm "Khác" (topSeries), khối chart (reportChart), DTO query chung,
// kiểm khoảng ngày (Q-128) và phạm vi (G5). Mỗi báo cáo (B2 → B6) thêm controller, service, repository của mình và đăng ký ở đây.
// Không module nào import `reports` (giữ DAG không vòng, M15 mục 10).
import { Module, type Provider } from '@nestjs/common';
import { ReportsInboundController } from './controllers/reports-inbound.controller.js';
import { SupplierReceiptsController } from './controllers/supplier-receipts.controller.js';
import { PoTrackingController } from './controllers/po-tracking.controller.js';
import { PO_TRACKING_REPOSITORY } from './po-tracking.ports.js';
import { INBOUND_SCHEDULE_REPOSITORY } from './ports.js';
import { SqlInboundScheduleRepository } from './repositories/sql-inbound-schedule.repository.js';
import { SqlPoTrackingRepository } from './repositories/sql-po-tracking.repository.js';
import { SqlSupplierReceiptsRepository } from './repositories/sql-supplier-receipts.repository.js';
import { GetPoTrackingService } from './services/get-po-tracking.service.js';
import { GetSupplierReceiptsService } from './services/get-supplier-receipts.service.js';
import { ListInboundScheduleService } from './services/list-inbound-schedule.service.js';
import { ListPoSuppliersService } from './services/list-po-suppliers.service.js';
import { SUPPLIER_RECEIPTS_REPOSITORY } from './supplier-receipts.ports.js';

export const REPORT_SERVICES: Provider[] = [ListInboundScheduleService, GetSupplierReceiptsService, GetPoTrackingService, ListPoSuppliersService];
export const REPORT_CONTROLLERS = [ReportsInboundController, SupplierReceiptsController, PoTrackingController];

@Module({
  controllers: REPORT_CONTROLLERS,
  providers: [
    { provide: INBOUND_SCHEDULE_REPOSITORY, useClass: SqlInboundScheduleRepository },
    { provide: SUPPLIER_RECEIPTS_REPOSITORY, useClass: SqlSupplierReceiptsRepository },
    { provide: PO_TRACKING_REPOSITORY, useClass: SqlPoTrackingRepository },
    ...REPORT_SERVICES,
  ],
})
export class ReportsModule {}
