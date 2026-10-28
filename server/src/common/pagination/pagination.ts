// Helper phân trang dùng chung (GV-08, skill.md mục 8): page, pageSize (all / 50 / 20 / 10), sort, order, search.
// Danh sách lấy từ SP: truyền PageRequest vào SP (OFFSET/FETCH), SP trả tổng số dòng → buildPageMeta.
// Danh sách tính ở domain (vị thế F04): tính xong mới sắp xếp, cắt trang bằng paginateArray (đặc tả E.2).
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export const PAGE_SIZES = ['all', '50', '20', '10'] as const;
export type PageSizeOption = (typeof PAGE_SIZES)[number];
/** Cận trên của số trang: offset = (page-1)*pageSize phải vừa kiểu INT của SP (RS-01). */
export const MAX_PAGE = 1_000_000;
export const DEFAULT_PAGE_SIZE: PageSizeOption = '20';

export interface PageMeta {
  page: number;
  /** 'all' khi lấy tất cả. */
  pageSize: number | 'all';
  totalItems: number;
  totalPages: number;
}

/** Yêu cầu phân trang đã chuẩn hóa. `limit` null = lấy tất cả. */
export interface PageRequest {
  page: number;
  limit: number | null;
  offset: number;
  sort?: string;
  order: 'asc' | 'desc';
  search?: string;
}

/** DTO query chung; DTO của từng danh sách kế thừa lớp này và thêm bộ lọc riêng, kiểm `sort` theo danh sách cột cho phép. */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  page?: number;

  @ApiPropertyOptional({ enum: PAGE_SIZES, default: DEFAULT_PAGE_SIZE, description: '"all" = tất cả' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : String(value)))
  @IsIn(PAGE_SIZES as unknown as string[])
  pageSize?: PageSizeOption;

  @ApiPropertyOptional({ description: 'Tên cột sắp xếp (mỗi danh sách tự giới hạn cột cho phép)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  sort?: string;

  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  @IsIn(['asc', 'desc'])
  order?: 'asc' | 'desc';

  @ApiPropertyOptional({ description: 'Từ khóa tìm kiếm' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export function toPageRequest(query: PaginationQueryDto = {}): PageRequest {
  const page = query.page ?? 1;
  const size = query.pageSize ?? DEFAULT_PAGE_SIZE;
  const limit = size === 'all' ? null : Number(size);
  const search = query.search?.trim();
  return {
    page: limit === null ? 1 : page,
    limit,
    offset: limit === null ? 0 : (page - 1) * limit,
    sort: query.sort,
    order: query.order ?? 'asc',
    search: search ? search : undefined,
  };
}

export function buildPageMeta(request: PageRequest, totalItems: number): PageMeta {
  if (request.limit === null) return { page: 1, pageSize: 'all', totalItems, totalPages: totalItems > 0 ? 1 : 0 };
  return {
    page: request.page,
    pageSize: request.limit,
    totalItems,
    totalPages: Math.ceil(totalItems / request.limit),
  };
}

/** Cắt trang một mảng đã lọc, sắp xếp ở tầng ứng dụng. */
export function paginateArray<T>(items: readonly T[], request: PageRequest): { items: T[]; meta: PageMeta } {
  const slice = request.limit === null ? [...items] : items.slice(request.offset, request.offset + request.limit);
  return { items: slice, meta: buildPageMeta(request, items.length) };
}
