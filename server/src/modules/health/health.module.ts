import { Module } from '@nestjs/common';
import { HealthController } from './controllers/health.controller.js';
import { HEALTH_REPOSITORY } from './ports.js';
import { SqlHealthRepository } from './repositories/sql-health.repository.js';
import { GetHealthService } from './services/get-health.service.js';

@Module({
  controllers: [HealthController],
  providers: [GetHealthService, { provide: HEALTH_REPOSITORY, useClass: SqlHealthRepository }],
})
export class HealthModule {}
