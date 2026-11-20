// Khung module Báo cáo (F10, M15 bước B1): phạm vi nhà máy (BR-75, G5), tham số chung (DTO, khoảng mặc định, phân trang 50),
// module chưa có đường dẫn nào. Không cần CSDL.
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { ForbiddenError, ValidationError } from '../../src/common/errors.js';
import type { AuthUser } from '../../src/modules/auth/domain/AuthUser.js';
import { ReportRangeQueryDto } from '../../src/modules/reports/dto/report-query.dto.js';
import { SupplierReceiptsController } from '../../src/modules/reports/controllers/supplier-receipts.controller.js';
import { REPORT_CONTROLLERS } from '../../src/modules/reports/reports.module.js';
import { resolveReportRange, toReportPageRequest } from '../../src/modules/reports/services/report-query.js';
import { REPORT_FACTORY_OUT_OF_SCOPE, REPORT_NO_FACTORY, resolveReportScope } from '../../src/modules/reports/services/report-scope.js';

const BD = 2;
const DN = 1;
const user = (factoryScope: AuthUser['factoryScope'], factoryIds: number[] = []): AuthUser => ({
  userId: 7,
  username: 'u',
  role: factoryScope === 'ALL' ? 'PLANNER' : 'FACTORY',
  factoryScope,
  factoryIds,
  permissions: ['report.view'],
});

function forbidden(fn: () => unknown): string {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(ForbiddenError);
    return (e as Error).message;
  }
  throw new Error('không ném lỗi');
}

describe('AC-RPT-00.3: phạm vi nhà máy của báo cáo (BR-75, G5)', () => {
  it('AC-RPT-00.3: phạm vi ALL → không giới hạn (onlyUserId null), chọn được mọi nhà máy', () => {
    expect(resolveReportScope(user('ALL'))).toEqual({ onlyUserId: null, factoryId: null });
    expect(resolveReportScope(user('ALL'), DN)).toEqual({ onlyUserId: null, factoryId: DN });
  });

  it('AC-RPT-00.3: FACTORY gán BD → SP lọc theo tài khoản; chọn BD được, gửi factoryId của DN → 403', () => {
    expect(resolveReportScope(user('ASSIGNED', [BD]))).toEqual({ onlyUserId: 7, factoryId: null });
    expect(resolveReportScope(user('ASSIGNED', [BD]), BD)).toEqual({ onlyUserId: 7, factoryId: BD });
    expect(forbidden(() => resolveReportScope(user('ASSIGNED', [BD]), DN))).toBe(REPORT_FACTORY_OUT_OF_SCOPE);
  });

  it('AC-RPT-00.3: tài khoản ASSIGNED không có nhà máy nào → 403 (mặc định từ chối), kể cả khi không chọn nhà máy', () => {
    expect(forbidden(() => resolveReportScope(user('ASSIGNED', [])))).toBe(REPORT_NO_FACTORY);
    expect(forbidden(() => resolveReportScope(user('ASSIGNED', []), BD))).toBe(REPORT_NO_FACTORY);
  });
});

describe('AC-RPT-00.7: tham số chung của báo cáo', () => {
  const dto = (q: Record<string, unknown>) => plainToInstance(ReportRangeQueryDto, q);
  const errorsOf = (q: Record<string, unknown>) => validateSync(dto(q), { whitelist: true, forbidNonWhitelisted: true }).map((e) => e.property);

  it('AC-RPT-00.7: DTO nhận khoảng, kiểu kỳ, nhà máy, nguyên liệu, phân trang; sai dạng → lỗi theo trường', () => {
    expect(errorsOf({ from: '2026-11-16', to: '2026-11-29', granularity: 'week', factoryId: '2', materialId: '5', page: '1', pageSize: 'all' })).toEqual([]);
    expect(errorsOf({ from: '16/11/2026' })).toEqual(['from']);
    expect(errorsOf({ to: '2026-13-01' })).toEqual(['to']);
    expect(errorsOf({ granularity: 'quarter' })).toEqual(['granularity']);
    expect(errorsOf({ factoryId: '0' })).toEqual(['factoryId']);
    expect(errorsOf({ thamSoLa: '1' })).toEqual(['thamSoLa']); // tham số lạ → 400 (whitelist của ValidationPipe chung)
  });

  it('Q-128: thiếu trường nào lấy mặc định của báo cáo; vượt giới hạn sau khi ghép vẫn → 400', () => {
    const defaults = { from: '2026-11-16', to: '2026-12-13', granularity: 'week' as const };
    expect(resolveReportRange({}, defaults)).toEqual(defaults);
    expect(resolveReportRange({ granularity: 'day' }, defaults)).toEqual({ ...defaults, granularity: 'day' });
    expect(() => resolveReportRange({ from: '2026-01-01', granularity: 'day' }, defaults)).toThrow(ValidationError);
  });

  it('AC-RPT-00.5: bảng báo cáo mặc định 50 dòng mỗi trang; "all" lấy tất cả', () => {
    expect(toReportPageRequest(dto({}))).toMatchObject({ page: 1, limit: 50, offset: 0 });
    expect(toReportPageRequest(dto({ page: 2, pageSize: '10' }))).toMatchObject({ page: 2, limit: 10, offset: 10 });
    expect(toReportPageRequest(dto({ pageSize: 'all' }))).toMatchObject({ limit: null });
  });
});

describe('M15: controller đã đăng ký (mỗi báo cáo B2 → B6 thêm một)', () => {
  it('mọi controller đăng ký nằm dưới /reports; báo cáo bị cắt thì không đăng ký, không để API trả 501', () => {
    for (const controller of REPORT_CONTROLLERS) expect(Reflect.getMetadata('path', controller)).toBe('reports');
  });
});
