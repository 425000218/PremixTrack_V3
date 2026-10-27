// Module M09: xem nhật ký thao tác (F01c). GHI nhật ký vẫn ở common/audit (mọi module dùng chung, không module nào tự ghi sys_Audit_Log).
import { Module, type Provider } from '@nestjs/common';
import { AuditLogsController } from './controllers/audit-logs.controller.js';
import { AUDIT_LOG_REPOSITORY } from './ports.js';
import { SqlAuditLogRepository } from './repositories/sql-audit-log.repository.js';
import { ListAuditLogsService } from './services/list-audit-logs.service.js';

export const AUDIT_VIEW_INFRASTRUCTURE: Provider[] = [{ provide: AUDIT_LOG_REPOSITORY, useClass: SqlAuditLogRepository }];
export const AUDIT_VIEW_SERVICES: Provider[] = [ListAuditLogsService];

@Module({
  controllers: [AuditLogsController],
  providers: [...AUDIT_VIEW_INFRASTRUCTURE, ...AUDIT_VIEW_SERVICES],
})
export class AuditModule {}
