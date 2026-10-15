import { Global, Module } from '@nestjs/common';
import { AUDIT_WRITER } from './audit/audit-writer.js';
import { SqlAuditWriter } from './audit/sql-audit-writer.js';
import { AppClock } from './time/app-clock.js';

/** Dịch vụ dùng chung cho mọi module: đồng hồ theo APP_TIMEZONE, nhật ký thao tác (usp_Audit_Write). */
@Global()
@Module({
  providers: [AppClock, { provide: AUDIT_WRITER, useClass: SqlAuditWriter }],
  exports: [AppClock, AUDIT_WRITER],
})
export class CommonModule {}
