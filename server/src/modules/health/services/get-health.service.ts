// Lớp 2: một use case — tổng hợp trạng thái ứng dụng, giờ ("hôm nay" theo APP_TIMEZONE, G9) và CSDL.
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import { HEALTH_REPOSITORY, type DatabaseHealth, type HealthRepository } from '../ports.js';

/** Mức tương thích bắt buộc (SQL Server 2019, G10). */
export const REQUIRED_COMPATIBILITY_LEVEL = 150;

export interface HealthReport {
  /** UP khi CSDL UP và đúng mức 150; DEGRADED khi ứng dụng chạy nhưng CSDL chưa sẵn sàng. */
  status: 'UP' | 'DEGRADED';
  serverTimeUtc: string;
  timeZone: string;
  today: string;
  database: DatabaseHealth & { compatibilityOk?: boolean };
}

@Injectable()
export class GetHealthService {
  constructor(
    @Inject(HEALTH_REPOSITORY) private readonly repository: HealthRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(): Promise<HealthReport> {
    const db = await this.repository.checkDatabase();
    const compatibilityOk =
      db.status === 'UP' && db.compatibilityLevel !== undefined ? db.compatibilityLevel === REQUIRED_COMPATIBILITY_LEVEL : undefined;
    return {
      status: db.status === 'UP' && compatibilityOk !== false ? 'UP' : 'DEGRADED',
      serverTimeUtc: this.clock.now().toISOString(),
      timeZone: this.clock.timeZone,
      today: this.clock.today(),
      database: compatibilityOk === undefined ? db : { ...db, compatibilityOk },
    };
  }
}
