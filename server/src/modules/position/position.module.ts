// Module Vị thế (F04a, M04): bảng vị thế, chi tiết cặp, ngày chốt; chỉ đọc. Công thức nằm ở domain/ (chép từ FE).
// Nhu cầu sửa tay: F04b (module riêng). Dự phóng 28 ngày (chi tiết cặp) và đầu vào đề xuất lịch giao (F04c, bước 13) có ở đây.
import { Module, type Provider } from '@nestjs/common';
import { PositionController } from './controllers/position.controller.js';
import { XlsxPositionWorkbookBuilder } from './infrastructure/excel/position-workbook.js';
import { POSITION_REPOSITORY, POSITION_WORKBOOK_BUILDER } from './ports.js';
import { SqlPositionRepository } from './repositories/sql-position.repository.js';
import { ExportPositionService } from './services/export-position.service.js';
import { GetPositionDetailService } from './services/get-position-detail.service.js';
import { ListPositionService } from './services/list-position.service.js';
import { SummarizePositionService } from './services/summarize-position.service.js';
import { LoadPositionRowsService } from './services/load-position-rows.service.js';
import { LoadSuggestionBasesService } from './services/load-suggestion-bases.service.js';
import { ListSnapshotDatesService } from './services/list-snapshot-dates.service.js';

export const POSITION_SERVICES: Provider[] = [{ provide: POSITION_WORKBOOK_BUILDER, useClass: XlsxPositionWorkbookBuilder }, ExportPositionService, LoadPositionRowsService, LoadSuggestionBasesService, ListPositionService, SummarizePositionService, GetPositionDetailService, ListSnapshotDatesService];
export const POSITION_CONTROLLERS = [PositionController];

@Module({
  controllers: POSITION_CONTROLLERS,
  providers: [{ provide: POSITION_REPOSITORY, useClass: SqlPositionRepository }, ...POSITION_SERVICES],
  // Bảng điều khiển (F05) dùng lại cách tính vị thế này, không tính lại.
  exports: [LoadPositionRowsService, LoadSuggestionBasesService],
})
export class PositionModule {}
