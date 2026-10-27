// Use case: xem nhật ký thao tác (M09, F01c; AC-ADM-03.1, .4). Quyền audit.view kiểm ở Guard. Đổi "từ ngày, đến ngày"
// (theo APP_TIMEZONE, G9) sang khoảng thời điểm UTC [từ, đến) trước khi gọi SP; che giá trị bí mật trong chi tiết.
import { Inject, Injectable } from '@nestjs/common';
import type { AuditResult } from '../../../common/audit/audit-writer.js';
import { ValidationError, type ErrorDetail } from '../../../common/errors.js';
import { buildPageMeta, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { isCalendarDate, maskSecrets, nextDay, startOfDayUtc } from '../domain/auditView.js';
import { AUDIT_LOG_REPOSITORY, type AuditLogEntry, type AuditLogRepository, type AuditSortColumn } from '../ports.js';

export interface ListAuditLogsInput {
  page: PageRequest;
  userId?: number;
  action?: string;
  entityType?: string;
  result?: AuditResult;
  /** YYYY-MM-DD theo múi giờ ứng dụng, gồm cả ngày này. */
  fromDate?: string;
  /** YYYY-MM-DD theo múi giờ ứng dụng, gồm cả ngày này. */
  toDate?: string;
}

export interface ListAuditLogsResult {
  items: AuditLogEntry[];
  meta: PageMeta;
}

@Injectable()
export class ListAuditLogsService {
  constructor(
    @Inject(AUDIT_LOG_REPOSITORY) private readonly logs: AuditLogRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ListAuditLogsInput): Promise<ListAuditLogsResult> {
    const details: ErrorDetail[] = [];
    if (input.fromDate && !isCalendarDate(input.fromDate)) details.push({ field: 'fromDate', message: 'Ngày không hợp lệ (YYYY-MM-DD)' });
    if (input.toDate && !isCalendarDate(input.toDate)) details.push({ field: 'toDate', message: 'Ngày không hợp lệ (YYYY-MM-DD)' });
    if (details.length === 0 && input.fromDate && input.toDate && input.toDate < input.fromDate) {
      details.push({ field: 'toDate', message: 'Đến ngày không được trước từ ngày' });
    }
    if (details.length > 0) throw new ValidationError('Khoảng ngày không hợp lệ', details);

    const { page } = input;
    const { items, totalItems } = await this.logs.list({
      search: page.search,
      userId: input.userId,
      action: input.action,
      entityType: input.entityType,
      result: input.result,
      fromUtc: input.fromDate ? startOfDayUtc(input.fromDate, this.clock.timeZone) : undefined,
      toUtc: input.toDate ? startOfDayUtc(nextDay(input.toDate), this.clock.timeZone) : undefined,
      // Controller đã giới hạn sort theo AUDIT_SORT_COLUMNS.
      sort: (page.sort as AuditSortColumn | undefined) ?? 'occurredAt',
      order: page.order,
      offset: page.offset,
      limit: page.limit,
    });
    return { items: items.map((e) => ({ ...e, detail: maskSecrets(e.detail) })), meta: buildPageMeta(page, totalItems) };
  }
}
