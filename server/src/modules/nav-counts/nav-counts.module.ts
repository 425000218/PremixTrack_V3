// Module Số đếm thanh bên (B7): chỉ đọc. Số cặp Nguy cấp lấy từ PositionModule (không tính lại mức); hai số đề nghị qua usp_Nav_Counts.
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { NavCountsController } from './controllers/nav-counts.controller.js';
import { NAV_COUNTS_REPOSITORY } from './ports.js';
import { SqlNavCountsRepository } from './repositories/sql-nav-counts.repository.js';
import { GetNavCountsService } from './services/get-nav-counts.service.js';

export const NAV_COUNTS_SERVICES: Provider[] = [GetNavCountsService];
export const NAV_COUNTS_CONTROLLERS = [NavCountsController];

@Module({
  imports: [PositionModule],
  controllers: NAV_COUNTS_CONTROLLERS,
  providers: [{ provide: NAV_COUNTS_REPOSITORY, useClass: SqlNavCountsRepository }, ...NAV_COUNTS_SERVICES],
})
export class NavCountsModule {}
