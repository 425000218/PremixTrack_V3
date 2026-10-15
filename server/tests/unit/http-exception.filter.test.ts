// Exception Filter (GV-07, G7): lỗi nghiệp vụ, THROW 504xx của SP, HttpException, lỗi lạ → mã HTTP + gói lỗi chuẩn.
import { HttpException, NotFoundException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ConflictError, ForbiddenError, NotFoundError, TooManyRequestsError, UnauthorizedError, ValidationError } from '../../src/common/errors.js';
import { mapException, sqlErrorNumber } from '../../src/common/http/http-exception.filter.js';

/** Giả lỗi RequestError của driver mssql khi SP chạy THROW <number>. */
function sqlError(number: number, message: string): Error {
  return Object.assign(new Error(message), { name: 'RequestError', number });
}

describe('mapException', () => {
  it.each([
    [new ValidationError('sai', [{ field: 'a', message: 'b' }]), 400, 'VALIDATION_ERROR'],
    [new UnauthorizedError('x'), 401, 'UNAUTHORIZED'],
    [new ForbiddenError('x'), 403, 'FORBIDDEN'],
    [new NotFoundError('x'), 404, 'NOT_FOUND'],
    [new ConflictError('x'), 409, 'CONFLICT'],
  ])('AppError %s → %i', (err, status, code) => {
    const m = mapException(err);
    expect(m.status).toBe(status);
    expect(m.body).toEqual({ success: false, error: { code, message: err.message, details: err.details } });
    expect(m.unexpected).toBe(false);
  });

  it.each([
    [50400, 400, 'VALIDATION_ERROR'],
    [50401, 401, 'UNAUTHORIZED'],
    [50403, 403, 'FORBIDDEN'],
    [50404, 404, 'NOT_FOUND'],
    [50409, 409, 'CONFLICT'],
  ])('THROW %i trong stored procedure → %i, giữ thông báo tiếng Việt của SP', (number, status, code) => {
    const m = mapException(sqlError(number, 'Tổng lượng khóa vượt tồn hiện có'));
    expect(m.status).toBe(status);
    expect(m.body.error).toEqual({ code, message: 'Tổng lượng khóa vượt tồn hiện có', details: [] });
  });

  it('lỗi SQL bọc trong QueryFailedError (driverError) vẫn đọc được số lỗi', () => {
    expect(sqlErrorNumber({ driverError: { number: 50404 } })).toBe(50404);
  });

  it('trùng khóa 2627 / 2601 → 409, không lộ tên ràng buộc', () => {
    for (const n of [2601, 2627]) {
      const m = mapException(sqlError(n, "Violation of UNIQUE KEY constraint 'UQ_Req_Code'"));
      expect(m.status).toBe(409);
      expect(m.body.error.message).not.toContain('UQ_');
    }
  });

  it('lỗi SQL khác → 500, không lộ câu lỗi SQL', () => {
    const m = mapException(sqlError(547, "The INSERT statement conflicted with the FOREIGN KEY constraint 'FK_x'"));
    expect(m.status).toBe(500);
    expect(m.body.error.message).not.toContain('FK_x');
    expect(m.unexpected).toBe(true);
  });

  it('HttpException của NestJS giữ mã và thông báo', () => {
    const m = mapException(new NotFoundException('Cannot GET /x'));
    expect(m.status).toBe(404);
    expect(m.body.error.code).toBe('NOT_FOUND');
    expect(mapException(new HttpException('chậm lại', 429)).body.error.code).toBe('TOO_MANY_REQUESTS');
  });

  it('lỗi lạ → 500 với thông báo chung, ghi log', () => {
    const m = mapException(new TypeError('Cannot read properties of undefined'));
    expect(m).toMatchObject({ status: 500, unexpected: true, body: { success: false, error: { code: 'INTERNAL_ERROR' } } });
    expect(m.body.error.message).not.toContain('undefined');
  });
});

describe('mapException: 429 (bước 1)', () => {
  it('TooManyRequestsError → 429, mã TOO_MANY_REQUESTS, header Retry-After', () => {
    const m = mapException(new TooManyRequestsError('chặn tạm', 660));
    expect(m.status).toBe(429);
    expect(m.body.error.code).toBe('TOO_MANY_REQUESTS');
    expect(m.headers).toEqual({ 'Retry-After': '660' });
    expect(m.unexpected).toBe(false);
  });
});
