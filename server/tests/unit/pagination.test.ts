// Helper phân trang (GV-08): Tất cả / 50 / 20 / 10, meta { page, pageSize, totalItems, totalPages }.
import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../src/common/errors.js';
import { createValidationPipe } from '../../src/common/http/validation.js';
import { MAX_PAGE, buildPageMeta, paginateArray, PaginationQueryDto, toPageRequest } from '../../src/common/pagination/pagination.js';

describe('toPageRequest', () => {
  it('mặc định trang 1, 20 dòng, tăng dần', () => {
    expect(toPageRequest()).toEqual({ page: 1, limit: 20, offset: 0, sort: undefined, order: 'asc', search: undefined });
  });

  it('pageSize all = lấy tất cả, bỏ số trang', () => {
    expect(toPageRequest({ page: 3, pageSize: 'all' })).toMatchObject({ page: 1, limit: null, offset: 0 });
  });

  it('tính offset và cắt khoảng trắng của từ khóa', () => {
    expect(toPageRequest({ page: 3, pageSize: '10', search: '  premix ', order: 'desc' })).toMatchObject({
      offset: 20,
      limit: 10,
      search: 'premix',
      order: 'desc',
    });
    expect(toPageRequest({ search: '   ' }).search).toBeUndefined();
  });
});

describe('buildPageMeta, paginateArray', () => {
  it('làm tròn lên số trang', () => {
    expect(buildPageMeta(toPageRequest({ page: 2, pageSize: '20' }), 41)).toEqual({
      page: 2,
      pageSize: 20,
      totalItems: 41,
      totalPages: 3,
    });
  });

  it('danh sách rỗng có 0 trang', () => {
    expect(buildPageMeta(toPageRequest(), 0).totalPages).toBe(0);
    expect(buildPageMeta(toPageRequest({ pageSize: 'all' }), 0)).toEqual({ page: 1, pageSize: 'all', totalItems: 0, totalPages: 0 });
  });

  it('cắt đúng trang cuối', () => {
    const items = Array.from({ length: 25 }, (_, i) => i + 1);
    const { items: page3, meta } = paginateArray(items, toPageRequest({ page: 3, pageSize: '10' }));
    expect(page3).toEqual([21, 22, 23, 24, 25]);
    expect(meta).toEqual({ page: 3, pageSize: 10, totalItems: 25, totalPages: 3 });
  });
});

describe('PaginationQueryDto qua ValidationPipe', () => {
  const pipe = createValidationPipe();
  const meta = { type: 'query' as const, metatype: PaginationQueryDto };

  it('đổi chuỗi query thành số, chữ thường', async () => {
    const dto = (await pipe.transform({ page: '2', pageSize: 'ALL', order: 'DESC' }, meta)) as PaginationQueryDto;
    expect(dto).toMatchObject({ page: 2, pageSize: 'all', order: 'desc' });
  });

  it('RS-01: page vượt cận trên (tràn INT của offset) → ValidationError, không xuống SP', async () => {
    const err = await pipe.transform({ page: '99999999999' }, meta).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    expect((err as ValidationError).details.map((d) => d.field)).toContain('page');
    expect(await pipe.transform({ page: String(MAX_PAGE) }, meta)).toMatchObject({ page: MAX_PAGE });
  });

  it('pageSize ngoài Tất cả / 50 / 20 / 10 và trường lạ → ValidationError có danh sách trường', async () => {
    const err = await pipe.transform({ pageSize: '7', page: '0', hack: '1' }, meta).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ValidationError);
    const fields = (err as ValidationError).details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['pageSize', 'page', 'hack']));
  });
});
