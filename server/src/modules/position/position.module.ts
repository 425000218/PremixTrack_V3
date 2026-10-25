// Module Vị thế (F04a, M04): bảng vị thế, chi tiết cặp, ngày chốt; chỉ đọc. Công thức nằm ở domain/ (chép từ FE).
// Nhu cầu sửa tay (F04b) và dự phóng 28 ngày (F04c) thêm ở các bước sau.
import { Module, type Provider } from '@nestjs/common';
import { PositionController } from './controllers/position.controller.js';
import { POSITION_REPOSITORY } from './ports.js';
import { SqlPositionRepository } from './repositories/sql-position.repository.js';
import { GetPositionDetailService } from './services/get-position-detail.service.js';
import { ListPositionService } from './services/list-position.service.js';
import { LoadPositionRowsService } from './services/load-position-rows.service.js';
import { ListSnapshotDatesService } from './services/list-snapshot-dates.service.js';

export const POSITION_SERVICES: Provider[] = [LoadPositionRowsService, ListPositionService, GetPositionDetailService, ListSnapshotDatesService];
export const POSITION_CONTROLLERS = [PositionController];

@Module({
  controllers: POSITION_CONTROLLERS,
  providers: [{ provide: POSITION_REPOSITORY, useClass: SqlPositionRepository }, ...POSITION_SERVICES],
  // Bảng điều khiển (F05) dùng lại cách tính vị thế này, không tính lại.
  exports: [LoadPositionRowsService],
})
export class PositionModule {}
