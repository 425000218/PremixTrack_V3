// Use case: dữ liệu cũ hay không (BR-48). Lấy hôm nay theo APP_TIMEZONE từ AppClock (G9), dữ liệu thô từ repository,
// rồi để domain so sánh. Chỉ đọc; không có phạm vi nhà máy vì ngày chốt là của cả hệ thống.
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import { evaluateDataFreshness, type DataFreshness } from '../domain/dataFreshness.js';
import { DATA_FRESHNESS_REPOSITORY, FRESHNESS_IMPORT_TYPES, type DataFreshnessRepository, type FreshnessImportType } from '../ports.js';

/** Lần nạp gần nhất của một loại file; loại chưa nạp lần nào: hai trường null. */
export interface ImportFreshnessView {
  batchType: FreshnessImportType;
  latestSnapshotDate: string | null;
  lastImportedAt: string | null;
}

export interface DataFreshnessView extends DataFreshness {
  /** Đủ 6 loại theo thứ tự FRESHNESS_IMPORT_TYPES (thẻ Ngày chốt ở thanh trên). */
  imports: ImportFreshnessView[];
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
    const imports = FRESHNESS_IMPORT_TYPES.map((batchType): ImportFreshnessView => {
      const fact = facts.imports.find((f) => f.batchType === batchType);
      return { batchType, latestSnapshotDate: fact?.latestSnapshotDate ?? null, lastImportedAt: fact?.lastImportedAt ?? null };
    });
    return {
      today,
      latestSnapshotDate: facts.latestSnapshotDate,
      staleDataDays: facts.staleDataDays,
      imports,
      ...evaluateDataFreshness({ today, latestSnapshotDate: facts.latestSnapshotDate, staleDataDays: facts.staleDataDays }),
    };
  }
}
