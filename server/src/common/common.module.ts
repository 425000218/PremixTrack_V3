import { Global, Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { AUDIT_WRITER } from './audit/audit-writer.js';
import { SqlAuditWriter } from './audit/sql-audit-writer.js';
import { InvalidateReadCacheInterceptor } from './cache/invalidate-read-cache.interceptor.js';
import { ReadCacheRegistry } from './cache/read-cache-registry.js';
import { AppClock } from './time/app-clock.js';

/** Dịch vụ dùng chung cho mọi module: đồng hồ theo APP_TIMEZONE, nhật ký thao tác (usp_Audit_Write), cache đọc và việc xóa cache sau request ghi. */
@Global()
@Module({
  providers: [AppClock, { provide: AUDIT_WRITER, useClass: SqlAuditWriter }, ReadCacheRegistry, { provide: APP_INTERCEPTOR, useClass: InvalidateReadCacheInterceptor }],
  exports: [AppClock, AUDIT_WRITER, ReadCacheRegistry],
})
export class CommonModule {}
