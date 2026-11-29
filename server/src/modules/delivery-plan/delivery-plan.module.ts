// Module Kế hoạch giao (F07, M07): xem lưới tuần, PO còn lại, lưu cả lưới một transaction. Quy tắc ở domain/ (chép từ FE): planRules, reconcile.
// Đề xuất lịch giao (F04c, GET /delivery-plans/suggestions): chỉ đọc; đầu vào từ PositionModule, tính ở position/domain.
import { Module, type Provider } from '@nestjs/common';
import { PositionModule } from '../position/position.module.js';
import { DeliveryPlansController } from './controllers/delivery-plans.controller.js';
import { ConfigService } from '@nestjs/config';
import { APP_CONFIG, type AppConfig } from '../../config/configuration.js';
import { LocalSnapshotImageStore } from './infrastructure/local-snapshot-image-store.js';
import { DELIVERY_PLAN_REPOSITORY, SNAPSHOT_IMAGE_STORE } from './ports.js';
import { SaveSnapshotImageService } from './services/save-snapshot-image.service.js';
import { SqlDeliveryPlanRepository } from './repositories/sql-delivery-plan.repository.js';
import { GetPlanWeekService } from './services/get-plan-week.service.js';
import { ListPoOptionsService } from './services/list-po-options.service.js';
import { SavePlanWeekService } from './services/save-plan-week.service.js';
import { SuggestPlanWeekService } from './services/suggest-plan-week.service.js';

export const DELIVERY_PLAN_CONTROLLERS = [DeliveryPlansController];

/** Bộ lưu ảnh "Chụp lịch" (AC-DEL-02.11): SNAPSHOT_EXPORT_DIR trống → null (tính năng tắt, 409). */
export const SNAPSHOT_IMAGE_STORE_PROVIDER: Provider = {
  provide: SNAPSHOT_IMAGE_STORE,
  inject: [ConfigService],
  useFactory: (config: ConfigService) => {
    const dir = config.getOrThrow<AppConfig>(APP_CONFIG).snapshotExportDir;
    return dir ? new LocalSnapshotImageStore(dir) : null;
  },
};

/** Gồm cả bộ lưu ảnh để module test dựng từ mảng này vẫn đủ phụ thuộc (env trống → null). */
export const DELIVERY_PLAN_SERVICES: Provider[] = [GetPlanWeekService, ListPoOptionsService, SavePlanWeekService, SuggestPlanWeekService, SNAPSHOT_IMAGE_STORE_PROVIDER, SaveSnapshotImageService];

@Module({
  imports: [PositionModule],
  controllers: DELIVERY_PLAN_CONTROLLERS,
  providers: [{ provide: DELIVERY_PLAN_REPOSITORY, useClass: SqlDeliveryPlanRepository }, ...DELIVERY_PLAN_SERVICES],
})
export class DeliveryPlanModule {}
