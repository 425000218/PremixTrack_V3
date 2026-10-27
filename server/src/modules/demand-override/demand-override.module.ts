// Module Nhu cầu sửa tay (F04b, M04): danh sách, lịch sử, sửa / bỏ nhu cầu tháng. Quy tắc ở domain/overrideRules.ts (chép từ FE) và
// position/domain/demandOverride.ts. Vị thế (F04a) và Bảng điều khiển (F05) đọc dòng sửa tay qua usp_Position_LoadSnapshot nên tự phản
// ánh số mới; module này không phụ thuộc position.
import { Module, type Provider } from '@nestjs/common';
import { DemandOverridesController } from './controllers/demand-overrides.controller.js';
import { DEMAND_OVERRIDE_REPOSITORY } from './ports.js';
import { SqlDemandOverrideRepository } from './repositories/sql-demand-override.repository.js';
import { CreateDemandOverrideService } from './services/create-demand-override.service.js';
import { GetDemandOverrideHistoryService } from './services/get-demand-override-history.service.js';
import { ListDemandOverridesService } from './services/list-demand-overrides.service.js';

export const DEMAND_OVERRIDE_SERVICES: Provider[] = [ListDemandOverridesService, GetDemandOverrideHistoryService, CreateDemandOverrideService];
export const DEMAND_OVERRIDE_CONTROLLERS = [DemandOverridesController];

@Module({
  controllers: DEMAND_OVERRIDE_CONTROLLERS,
  providers: [{ provide: DEMAND_OVERRIDE_REPOSITORY, useClass: SqlDemandOverrideRepository }, ...DEMAND_OVERRIDE_SERVICES],
})
export class DemandOverrideModule {}
