// DTO của GET /demand-overrides, GET /demand-overrides/history, POST /demand-overrides (F04b; GV-05 class-validator, GV-12 Swagger).
// Body của POST chỉ khai các trường được phép (whitelist + forbidNonWhitelisted của ValidationPipe); quy tắc (kg ≥ 0 hoặc null, lý do
// bắt buộc ≤ 250, tháng, ngày) do domain/overrideRules.ts kiểm để có đúng một nơi (G3) và thông báo theo AC-LOC-03.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, IsIn, IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { DEMAND_OVERRIDE_SORT_COLUMNS } from '../ports.js';
import { MAX_DEMAND_KG, REASON_MAX_LENGTH } from '../domain/overrideRules.js';

const sortMessage = { message: `Chỉ sắp xếp theo: ${DEMAND_OVERRIDE_SORT_COLUMNS.join(', ')}` };
const monthMessage = { message: 'month phải có dạng YYYY-MM' };
const MONTH_PATTERN = /^\d{4}-\d{2}(-01)?$/;

export class ListDemandOverridesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: DEMAND_OVERRIDE_SORT_COLUMNS, default: 'createdAt', description: 'Mặc định: lần sửa mới nhất trước' })
  @IsOptional()
  @IsIn(DEMAND_OVERRIDE_SORT_COLUMNS as unknown as string[], sortMessage)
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

  @ApiPropertyOptional({ example: '2026-10', description: 'Tháng của nhu cầu, YYYY-MM' })
  @IsOptional()
  @IsString()
  @Matches(MONTH_PATTERN, monthMessage)
  month?: string;
}

export class DemandOverrideHistoryQueryDto {
  @ApiProperty({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @Type(() => Number)
  @IsInt({ message: 'factoryId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'factoryId bắt buộc, số nguyên dương' })
  factoryId: number;

  @ApiProperty({ description: 'Id nguyên liệu' })
  @Type(() => Number)
  @IsInt({ message: 'materialId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'materialId bắt buộc, số nguyên dương' })
  materialId: number;
}

export class CreateDemandOverrideDto {
  @ApiProperty({ description: 'Id nhà máy (trong phạm vi được giao)' })
  @Allow()
  factoryId: number;

  @ApiProperty({ description: 'Id nguyên liệu' })
  @Allow()
  materialId: number;

  @ApiProperty({ example: '2026-10', description: 'Tháng của nhu cầu: tháng của ngày chốt mới nhất hoặc tháng sau (BR-05b)' })
  @Allow()
  periodMonth: string;

  @ApiPropertyOptional({ format: 'date', nullable: true, description: 'Ngày áp dụng YYYY-MM-DD, trong tháng; bỏ trống = max(ngày chốt mới nhất, ngày 1 của tháng) (BR-05b)' })
  @Allow()
  effectiveDate?: string | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: MAX_DEMAND_KG,
    description: 'Nhu cầu tháng (kg nguyên ≥ 0). null = bỏ sửa tay / dùng Forecast (dòng mới, BR-05b); không được bỏ trường này',
  })
  @Allow()
  demandKg: number | null;

  @ApiProperty({ maxLength: REASON_MAX_LENGTH, description: 'Lý do, bắt buộc (BR-05a)' })
  @Allow()
  reason: string;
}

/** Một dòng nhu cầu sửa tay (một lần sửa hoặc bỏ). */
export class DemandOverrideItemView {
  @ApiProperty() overrideId: number;
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày 1 của tháng' }) periodMonth: string;
  @ApiProperty({ type: String, format: 'date' }) effectiveDate: string;
  @ApiProperty({ type: Number, nullable: true, description: 'null = bỏ sửa tay từ ngày áp dụng' }) demandKg: number | null;
  @ApiProperty() reason: string;
  @ApiProperty() createdByName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
  @ApiProperty({ description: 'Dòng mới nhất của (cặp, tháng): trạng thái hiện tại của tháng đó' }) isLatestOfMonth: boolean;
}

/** Dòng của danh sách (kèm mã, tên nhà máy và NL). */
export class DemandOverrideListItemView {
  @ApiProperty() overrideId: number;
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ type: String, format: 'date' }) periodMonth: string;
  @ApiProperty({ type: String, format: 'date' }) effectiveDate: string;
  @ApiProperty({ type: Number, nullable: true }) demandKg: number | null;
  @ApiProperty() reason: string;
  @ApiProperty() createdByName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
}

export class EditableMonthDto {
  @ApiProperty({ type: String, format: 'date', description: 'Ngày 1 của tháng sửa được' }) periodMonth: string;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày áp dụng mặc định, cũng là ngày muộn nhất được chọn' }) defaultEffectiveDate: string;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày sớm nhất được chọn' }) minEffectiveDate: string;
  @ApiProperty({ type: DemandOverrideItemView, nullable: true }) current: DemandOverrideItemView | null;
  @ApiProperty({ description: 'Đang có số sửa tay hiệu lực: chỉ khi đó mới bỏ sửa tay được' }) hasActiveOverride: boolean;
}

export class DemandOverrideHistoryView {
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày chốt mới nhất; null = chưa nạp, chưa sửa được' }) latestSnapshotDate: string | null;
  @ApiProperty({ type: [EditableMonthDto], description: 'Tháng của ngày chốt mới nhất và tháng sau (BR-05b); tháng cũ chỉ xem' }) editableMonths: EditableMonthDto[];
  @ApiProperty({ type: [DemandOverrideItemView], description: 'Mọi dòng của cặp, tháng mới nhất trước, mỗi lần sửa hoặc bỏ là một dòng' }) items: DemandOverrideItemView[];
}
