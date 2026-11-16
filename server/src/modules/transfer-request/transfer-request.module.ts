// Module Đề nghị điều chuyển giữa các nhà máy (F09, M14): đề xuất nguồn, tạo, danh sách, ứng viên khớp TO, đổi trạng thái, xuất Excel.
// Quy tắc ở domain/ (transferSuggestion: dư BR-60, thiếu BR-61, đề xuất; requestRules: mã, trạng thái, ngày cần; matchCandidates: BR-65).
// Dùng lại, không tính lại (G3): vị thế và hàm domain của `position` (PositionModule), gợi ý mua BR-25a sau BR-62 (PurchaseRequestModule),
// TransferLeadDays của cấu hình chung (MasterDataModule).
import { Module, type Provider } from '@nestjs/common';
import { MasterDataModule } from '../master-data/master-data.module.js';
import { PositionModule } from '../position/position.module.js';
import { PurchaseRequestModule } from '../purchase-request/purchase-request.module.js';
import { TransferRequestsController } from './controllers/transfer-requests.controller.js';
import { XlsxTransferWorkbookBuilder } from './infrastructure/excel/transfer-workbook.js';
import { TRANSFER_REQUEST_REPOSITORY, TRANSFER_WORKBOOK_BUILDER } from './ports.js';
import { SqlTransferRequestRepository } from './repositories/sql-transfer-request.repository.js';
import { ChangeTransferRequestStatusService } from './services/change-transfer-request-status.service.js';
import { CreateTransferRequestService } from './services/create-transfer-request.service.js';
import { ExportTransferRequestsService } from './services/export-transfer-requests.service.js';
import { ListMatchCandidatesService } from './services/list-match-candidates.service.js';
import { ListTransferRequestsService } from './services/list-transfer-requests.service.js';
import { ListTransferSourcesService } from './services/list-transfer-sources.service.js';
import { LoadTransferSourcesService } from './services/load-transfer-sources.service.js';

export const TRANSFER_REQUEST_SERVICES: Provider[] = [
  LoadTransferSourcesService,
  ListTransferSourcesService,
  ListTransferRequestsService,
  CreateTransferRequestService,
  ListMatchCandidatesService,
  ChangeTransferRequestStatusService,
  ExportTransferRequestsService,
];
export const TRANSFER_REQUEST_CONTROLLERS = [TransferRequestsController];

@Module({
  imports: [PositionModule, PurchaseRequestModule, MasterDataModule],
  controllers: TRANSFER_REQUEST_CONTROLLERS,
  providers: [
    { provide: TRANSFER_REQUEST_REPOSITORY, useClass: SqlTransferRequestRepository },
    { provide: TRANSFER_WORKBOOK_BUILDER, useClass: XlsxTransferWorkbookBuilder },
    ...TRANSFER_REQUEST_SERVICES,
  ],
})
export class TransferRequestModule {}
