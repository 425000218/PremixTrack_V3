// DTO của GET /blocks, POST /blocks, POST /blocks/:id/release (F06; GV-05 class-validator, GV-12 Swagger).
// DTO chỉ kiểm dạng dữ liệu; quy tắc (số kg nguyên > 0, lý do ≤ 250, ngày hợp lệ) service kiểm lại bằng domain/blockRules.ts.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { MAX_BLOCK_KG, REASON_MAX_LENGTH } from '../domain/blockRules.js';
import { BLOCK_SORT_COLUMNS } from '../ports.js';

export const BLOCK_STATUSES = ['ACTIVE', 'RELEASED'] as const;

const sortMessage = { message: `Chỉ sắp xếp theo: ${BLOCK_SORT_COLUMNS.join(', ')}` };
const dateMessage = (field: string) => ({ message: `${field} phải là ngày YYYY-MM-DD` });

export class ListBlocksQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: BLOCK_SORT_COLUMNS, default: 'startDate', description: 'Mặc định: lệnh bắt đầu mới nhất trước' })
  @IsOptional()
  @IsIn(BLOCK_SORT_COLUMNS as unknown as string[], sortMessage)
  declare sort?: string;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Id nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;

  @ApiPropertyOptional({ enum: BLOCK_STATUSES, description: 'ACTIVE = đang khóa (chưa có ngày kết thúc); RELEASED = đã mở khóa (BR-28)' })
  @IsOptional()
  @IsIn(BLOCK_STATUSES as unknown as string[], { message: `Trạng thái chỉ là: ${BLOCK_STATUSES.join(', ')}` })
  status?: 'ACTIVE' | 'RELEASED';
}

/** GET /blocks/summary: cùng bộ lọc với danh sách, trừ trạng thái (ba thẻ luôn cho thấy cả hai trạng thái). */
export class BlockSummaryQueryDto {
  @ApiPropertyOptional({ maxLength: 100, description: 'Tìm mã NL, tên NL, lý do' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Id nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;
}

export class BlockSummaryView {
  @ApiProperty({ description: 'Số lệnh đang khóa (chưa có ngày kết thúc)' }) activeCount: number;
  @ApiProperty({ description: 'Tổng kg của các lệnh đang khóa' }) activeKg: number;
  @ApiProperty({ description: 'Số lệnh đã mở khóa' }) releasedCount: number;
}

export class CreateBlockDto {
  @ApiProperty({ description: 'Id nhà máy (trong phạm vi được giao)' })
  @IsInt({ message: 'factoryId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'factoryId bắt buộc, số nguyên dương' })
  factoryId: number;

  @ApiProperty({ description: 'Id nguyên liệu' })
  @IsInt({ message: 'materialId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'materialId bắt buộc, số nguyên dương' })
  materialId: number;

  @ApiProperty({ minimum: 1, maximum: MAX_BLOCK_KG, description: 'Số kg khóa, nguyên > 0 (BR-28); tổng các lệnh đang khóa không vượt SOH (BR-28a)' })
  @IsInt({ message: 'Số kg nguyên lớn hơn 0 (BR-28)' })
  @Min(1, { message: 'Số kg nguyên lớn hơn 0 (BR-28)' })
  @Max(MAX_BLOCK_KG, { message: 'Số kg nguyên lớn hơn 0 (BR-28)' })
  blockedKg: number;

  @ApiPropertyOptional({ maxLength: REASON_MAX_LENGTH, nullable: true })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(REASON_MAX_LENGTH, { message: `Chuỗi tối đa ${REASON_MAX_LENGTH} ký tự` })
  reason?: string | null;

  @ApiProperty({ format: 'date', description: 'Ngày bắt đầu hiệu lực YYYY-MM-DD (form mặc định = ngày chốt đang xem)' })
  @IsDateString({ strict: true }, dateMessage('startDate'))
  startDate: string;
}

export class ReleaseBlockDto {
  @ApiProperty({ format: 'date', description: 'Ngày kết thúc YYYY-MM-DD, không trước ngày bắt đầu (bằng ngày bắt đầu được phép)' })
  @IsDateString({ strict: true }, dateMessage('endDate'))
  endDate: string;

  @ApiPropertyOptional({ maxLength: REASON_MAX_LENGTH, nullable: true, description: 'Ghi chú mở khóa; chỉ ghi vào nhật ký (không có cột riêng)' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @MaxLength(REASON_MAX_LENGTH, { message: `Chuỗi tối đa ${REASON_MAX_LENGTH} ký tự` })
  note?: string | null;
}

/** Một lệnh khóa trả ra API. */
export class BlockItemView {
  @ApiProperty() blockId: number;
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() blockedKg: number;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty({ type: String, format: 'date' }) startDate: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) endDate: string | null;
  @ApiProperty({ enum: BLOCK_STATUSES, description: 'Suy ra từ EndDate (BR-28): chưa có → ACTIVE, có → RELEASED' }) status: string;
  @ApiProperty() createdByName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
  @ApiProperty({ type: String, nullable: true }) releasedByName: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) releasedAt: string | null;
}
