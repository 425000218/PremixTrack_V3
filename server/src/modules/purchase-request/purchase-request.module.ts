// Module Đề nghị mua (F08, M08): gợi ý, tạo, danh sách, đổi trạng thái, xuất Excel. Quy tắc dữ liệu ở domain/requestRules.ts (chép từ FE);
// lượng gợi ý tính ở position/domain/suggestPurchaseQty từ kết quả vị thế (PositionModule export LoadPositionRowsService), không tính lại ở đây.
// F08b (Danh sách cần mua, PROPOSED) chưa làm.
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { PurchaseRequestsController } from './controllers/purchase-requests.controller.js';
import { XlsxRequestWorkbookBuilder } from './infrastructure/excel/request-workbook.js';
import { PURCHASE_REQUEST_REPOSITORY, REQUEST_WORKBOOK_BUILDER } from './ports.js';
import { SqlPurchaseRequestRepository } from './repositories/sql-purchase-request.repository.js';
import { ChangeRequestStatusService } from './services/change-request-status.service.js';
import { CreatePurchaseRequestsService } from './services/create-purchase-requests.service.js';
import { ExportPurchaseRequestsService } from './services/export-purchase-requests.service.js';
import { ListPurchaseRequestsService } from './services/list-purchase-requests.service.js';
import { ListSuggestionsService } from './services/list-suggestions.service.js';

export const PURCHASE_REQUEST_SERVICES: Provider[] = [
  ListSuggestionsService,
  CreatePurchaseRequestsService,
  ListPurchaseRequestsService,
  ChangeRequestStatusService,
  ExportPurchaseRequestsService,
];
export const PURCHASE_REQUEST_CONTROLLERS = [PurchaseRequestsController];

@Module({
  imports: [PositionModule],
  controllers: PURCHASE_REQUEST_CONTROLLERS,
  providers: [
    { provide: PURCHASE_REQUEST_REPOSITORY, useClass: SqlPurchaseRequestRepository },
    { provide: REQUEST_WORKBOOK_BUILDER, useClass: XlsxRequestWorkbookBuilder },
    ...PURCHASE_REQUEST_SERVICES,
  ],
})
export class PurchaseRequestModule {}
