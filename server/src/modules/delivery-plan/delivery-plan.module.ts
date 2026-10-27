// Module Kế hoạch giao (F07, M07): xem lưới tuần, PO còn lại, lưu cả lưới một transaction. Quy tắc ở domain/ (chép từ FE): planRules, reconcile.
// Đề xuất lịch giao (F04c, GET /delivery-plans/suggestions): chỉ đọc; đầu vào từ PositionModule, tính ở position/domain.
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { DeliveryPlansController } from './controllers/delivery-plans.controller.js';
import { DELIVERY_PLAN_REPOSITORY } from './ports.js';
import { SqlDeliveryPlanRepository } from './repositories/sql-delivery-plan.repository.js';
import { GetPlanWeekService } from './services/get-plan-week.service.js';
import { ListPoOptionsService } from './services/list-po-options.service.js';
import { SavePlanWeekService } from './services/save-plan-week.service.js';
import { SuggestPlanWeekService } from './services/suggest-plan-week.service.js';

export const DELIVERY_PLAN_SERVICES: Provider[] = [GetPlanWeekService, ListPoOptionsService, SavePlanWeekService, SuggestPlanWeekService];
export const DELIVERY_PLAN_CONTROLLERS = [DeliveryPlansController];

@Module({
  imports: [PositionModule],
  controllers: DELIVERY_PLAN_CONTROLLERS,
  providers: [{ provide: DELIVERY_PLAN_REPOSITORY, useClass: SqlDeliveryPlanRepository }, ...DELIVERY_PLAN_SERVICES],
})
export class DeliveryPlanModule {}
