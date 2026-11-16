// Module Đề nghị mua (F08, M08): gợi ý, tạo, danh sách, đổi trạng thái, xuất Excel. Quy tắc dữ liệu ở domain/requestRules.ts (chép từ FE);
// lượng gợi ý tính ở position/domain/suggestPurchaseQty từ kết quả vị thế (PositionModule export LoadPositionRowsService), không tính lại ở đây.
// F08b (Danh sách cần mua, US-SUP-10): AddPurchaseNeedService tự tính lượng thiếu tới C+28 bằng domain của position (Q-027 a).
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { PurchaseNeedsController } from './controllers/purchase-needs.controller.js';
import { PurchaseRequestsController } from './controllers/purchase-requests.controller.js';
import { XlsxRequestWorkbookBuilder } from './infrastructure/excel/request-workbook.js';
import { PURCHASE_NEED_REPOSITORY, PURCHASE_REQUEST_REPOSITORY, REQUEST_WORKBOOK_BUILDER } from './ports.js';
import { SqlPurchaseNeedRepository } from './repositories/sql-purchase-need.repository.js';
import { SqlPurchaseRequestRepository } from './repositories/sql-purchase-request.repository.js';
import { AddPurchaseNeedService } from './services/add-purchase-need.service.js';
import { ChangeNeedStatusService } from './services/change-need-status.service.js';
import { ChangeRequestStatusService } from './services/change-request-status.service.js';
import { CreatePurchaseRequestsService } from './services/create-purchase-requests.service.js';
import { ExportPurchaseRequestsService } from './services/export-purchase-requests.service.js';
import { ListPurchaseNeedsService } from './services/list-purchase-needs.service.js';
import { ListPurchaseRequestsService } from './services/list-purchase-requests.service.js';
import { ListSuggestionsService } from './services/list-suggestions.service.js';

export const PURCHASE_REQUEST_SERVICES: Provider[] = [
  ListSuggestionsService,
  CreatePurchaseRequestsService,
  ListPurchaseRequestsService,
  ChangeRequestStatusService,
  ExportPurchaseRequestsService,
  ListPurchaseNeedsService,
  AddPurchaseNeedService,
  ChangeNeedStatusService,
];
export const PURCHASE_REQUEST_CONTROLLERS = [PurchaseRequestsController, PurchaseNeedsController];

@Module({
  imports: [PositionModule],
  controllers: PURCHASE_REQUEST_CONTROLLERS,
  providers: [
    { provide: PURCHASE_REQUEST_REPOSITORY, useClass: SqlPurchaseRequestRepository },
    { provide: PURCHASE_NEED_REPOSITORY, useClass: SqlPurchaseNeedRepository },
    { provide: REQUEST_WORKBOOK_BUILDER, useClass: XlsxRequestWorkbookBuilder },
    ...PURCHASE_REQUEST_SERVICES,
  ],
  // Đề xuất nguồn điều chuyển (F09) lấy lượng thiếu = gợi ý mua BR-25a sau BR-62 từ đúng service này, không tính lại (G3).
  exports: [ListSuggestionsService],
})
export class PurchaseRequestModule {}
