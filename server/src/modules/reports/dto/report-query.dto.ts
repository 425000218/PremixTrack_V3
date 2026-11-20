// DTO query chung của năm báo cáo (Gói M15 mục 3; GV-05 class-validator, GV-12 Swagger). DTO chỉ kiểm dạng dữ liệu;
// giới hạn khoảng ngày theo kiểu kỳ (BR-74, Q-128) kiểm ở domain/reportPeriod.ts để mọi đường vào dùng một quy tắc.
// DTO của từng báo cáo (B2 → B6) kế thừa lớp này, thêm bộ lọc riêng và giới hạn `sort` theo cột của bảng.
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { REPORT_GRANULARITIES, type ReportGranularity } from '../domain/reportPeriod.js';

const dateMessage = (field: string) => ({ message: `${field} phải là ngày YYYY-MM-DD` });

export class ReportRangeQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'date', description: 'Từ ngày (gồm ngày này); bỏ trống = mặc định của báo cáo (Q-128)' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('from'))
  from?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Đến ngày (gồm ngày này); kỳ ngày tối đa 92 ngày, tuần và tháng tối đa 366 ngày (BR-74)' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('to'))
  to?: string;

  @ApiPropertyOptional({ enum: REPORT_GRANULARITIES, description: 'Kiểu kỳ: ngày, tuần (Thứ 2 → Chủ nhật), tháng' })
  @IsOptional()
  @IsIn(REPORT_GRANULARITIES as unknown as string[], { message: `Kiểu kỳ chỉ là: ${REPORT_GRANULARITIES.join(', ')}` })
  granularity?: ReportGranularity;

  @ApiPropertyOptional({ minimum: 1, description: 'Nhà máy; ngoài phạm vi được giao → 403 (BR-75)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ minimum: 1, description: 'Nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;
}
