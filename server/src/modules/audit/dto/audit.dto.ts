// DTO của GET /audit-logs (M09; GV-05 class-validator, GV-12 Swagger). Chỉ kiểm dạng; ngày lịch hợp lệ, khoảng ngày do service kiểm.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { AUDIT_SORT_COLUMNS } from '../ports.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const DATE = /^\d{4}-\d{2}-\d{2}$/;

export class ListAuditLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: AUDIT_SORT_COLUMNS, default: 'occurredAt', description: 'Mặc định mới nhất trước (order = desc)' })
  @IsOptional()
  @IsIn(AUDIT_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${AUDIT_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ description: 'Chỉ nhật ký của tài khoản này (UserID)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  userId?: number;

  @ApiPropertyOptional({ description: 'Khớp phần đầu mã hành động, vd "user" hoặc "role.update"', example: 'block' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  action?: string;

  @ApiPropertyOptional({ description: 'Khớp phần đầu loại đối tượng, vd "sys_Role"', example: 'sys_Role' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  entityType?: string;

  @ApiPropertyOptional({ enum: ['SUCCESS', 'FAILURE'] })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn(['SUCCESS', 'FAILURE'], { message: 'Phải là SUCCESS hoặc FAILURE' })
  result?: 'SUCCESS' | 'FAILURE';

  @ApiPropertyOptional({ example: '2026-10-01', description: 'Từ ngày (theo múi giờ ứng dụng), gồm cả ngày này' })
  @IsOptional()
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  fromDate?: string;

  @ApiPropertyOptional({ example: '2026-10-31', description: 'Đến ngày (theo múi giờ ứng dụng), gồm cả ngày này' })
  @IsOptional()
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  toDate?: string;
}

export class AuditLogEntryView {
  @ApiProperty() auditId: number;
  @ApiProperty({ example: '2026-10-27T08:15:30.000Z', description: 'ISO 8601 (UTC)' }) occurredAt: string;
  @ApiProperty({ type: Number, nullable: true }) userId: number | null;
  @ApiProperty({ type: String, nullable: true }) username: string | null;
  @ApiProperty({ example: 'role.update' }) action: string;
  @ApiProperty({ type: String, nullable: true, example: 'sys_Role' }) entityType: string | null;
  @ApiProperty({ type: String, nullable: true }) entityKey: string | null;
  @ApiProperty({ enum: ['SUCCESS', 'FAILURE'] }) result: string;
  @ApiProperty({ type: String, nullable: true, description: 'Có thể là JSON theo BR-53; giá trị bí mật đã che' }) detail: string | null;
  @ApiProperty({ type: String, nullable: true }) ipAddress: string | null;
}
