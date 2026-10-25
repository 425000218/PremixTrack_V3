// Use case: dữ liệu cũ hay không (BR-48). Lấy hôm nay theo APP_TIMEZONE từ AppClock (G9), dữ liệu thô từ repository,
// rồi để domain so sánh. Chỉ đọc; không có phạm vi nhà máy vì ngày chốt là của cả hệ thống.
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import { evaluateDataFreshness, type DataFreshness } from '../domain/dataFreshness.js';
import { DATA_FRESHNESS_REPOSITORY, type DataFreshnessRepository } from '../ports.js';

export interface DataFreshnessView extends DataFreshness {
  today: string;
  latestSnapshotDate: string | null;
  staleDataDays: number;
}

@Injectable()
export class GetDataFreshnessService {
  constructor(
    @Inject(DATA_FRESHNESS_REPOSITORY) private readonly repository: DataFreshnessRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(): Promise<DataFreshnessView> {
    const facts = await this.repository.load();
    const today = this.clock.today();
    return { today, ...facts, ...evaluateDataFreshness({ today, ...facts }) };
  }
}
