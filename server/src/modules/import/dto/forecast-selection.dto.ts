// DTO của file chốt dự báo (US-SUP-11; BR-55 → BR-57): query danh sách, body chọn / về mặc định, các lớp View cho Swagger (GV-12).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsDefined, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { FORECAST_VERSION_SORT_COLUMNS } from '../ports.js';
import { SELECTION_REASON_MAX_LENGTH } from '../domain/forecastSelectionRules.js';
import { FORECAST_SELECTION_SORT_COLUMNS } from '../services/forecast-version.services.js';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

export class ListForecastVersionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FORECAST_VERSION_SORT_COLUMNS, default: 'periodMonth' })
  @IsOptional()
  @IsIn(FORECAST_VERSION_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${FORECAST_VERSION_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ example: '2026-11', description: 'Tháng nhu cầu YYYY-MM; bỏ trống = mọi tháng' })
  @IsOptional()
  @Transform(trimmed)
  @Matches(MONTH, { message: 'month phải có dạng YYYY-MM' })
  month?: string;

  @ApiPropertyOptional({ description: 'Nhà máy (FactoryID)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;
}

export class ListForecastSelectionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FORECAST_SELECTION_SORT_COLUMNS, description: 'Mặc định: mới nhất trước (ngày hiệu lực)' })
  @IsOptional()
  @IsIn(FORECAST_SELECTION_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${FORECAST_SELECTION_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ example: '2026-11', description: 'Tháng nhu cầu YYYY-MM; bỏ trống = mọi tháng' })
  @IsOptional()
  @Transform(trimmed)
  @Matches(MONTH, { message: 'month phải có dạng YYYY-MM' })
  month?: string;

  @ApiPropertyOptional({ description: 'Nhà máy (FactoryID)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;
}

export class SelectForecastFinalDto {
  @ApiProperty({ example: '2026-11', description: 'Tháng dự báo YYYY-MM (chỉ tháng của ngày chốt mới nhất và tháng sau, Q-070)' })
  @Transform(trimmed)
  @IsString()
  @Matches(MONTH, { message: 'periodMonth phải có dạng YYYY-MM' })
  periodMonth!: string;

  @ApiProperty({ description: 'Nhà máy (FactoryID)' })
  @IsInt({ message: 'factoryId phải là số nguyên dương' })
  @Min(1, { message: 'factoryId phải là số nguyên dương' })
  factoryId!: number;

  @ApiProperty({
    type: String,
    format: 'date',
    nullable: true,
    description: 'Ngày bản (VersionDate) của file được chọn làm file chốt; null = về mặc định (BR-55, BR-57). Bắt buộc phải có trường này',
  })
  @IsDefined({ message: 'versionDate là bắt buộc: ngày bản YYYY-MM-DD, hoặc null để về mặc định' })
  @ValidateIf((o: SelectForecastFinalDto) => o.versionDate !== null)
  @IsDateString({ strict: true }, { message: 'versionDate phải là ngày YYYY-MM-DD hoặc null' })
  versionDate!: string | null;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày hiệu lực (trong tháng); bỏ trống = ngày chốt mới nhất (BR-57)' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'effectiveDate phải là ngày YYYY-MM-DD' })
  effectiveDate?: string;

  @ApiPropertyOptional({ maxLength: SELECTION_REASON_MAX_LENGTH })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(SELECTION_REASON_MAX_LENGTH)
  reason?: string;
}

export class ForecastVersionView {
  @ApiProperty({ type: String, format: 'date', description: 'Ngày 1 của tháng nhu cầu' }) periodMonth!: string;
  @ApiProperty() factoryId!: number;
  @ApiProperty() factoryCode!: string;
  @ApiProperty({ type: String, nullable: true }) factoryName!: string | null;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày bản (ngày lập file)' }) versionDate!: string;
  @ApiProperty({ type: Number, nullable: true }) forecastWeek!: number | null;
  @ApiProperty({ description: 'Lần nạp mới nhất đã ghi dòng của version-nhà máy này' }) batchId!: number;
  @ApiProperty() fileName!: string;
  @ApiProperty({ type: String, format: 'date-time' }) importedAt!: string;
  @ApiProperty() importedByUsername!: string;
  @ApiProperty() importedByName!: string;
  @ApiProperty({ description: 'Số dòng dự báo (số cặp NL) của nhà máy trong version' }) pairCount!: number;
  @ApiProperty({ description: 'Tổng kg của các dòng' }) totalKg!: number;
  @ApiProperty({ enum: ['SELECTED', 'DEFAULT'], nullable: true, description: 'Đang dùng: SELECTED (đã chọn), DEFAULT (mặc định), null (không dùng) — tính bằng chính hàm chọn dự báo của vị thế (BR-55) tại ngày chốt mới nhất của tháng' })
  usage!: 'SELECTED' | 'DEFAULT' | null;
  @ApiProperty({ description: 'Chọn làm file chốt được: tháng chọn được (Q-070) và ngày bản không sau ngày chốt mới nhất (Q-074)' }) selectable!: boolean;
}

export class ForecastSelectionView {
  @ApiProperty() selectionId!: number;
  @ApiProperty({ type: String, format: 'date' }) periodMonth!: string;
  @ApiProperty() factoryId!: number;
  @ApiProperty() factoryCode!: string;
  @ApiProperty({ type: String, nullable: true }) factoryName!: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'null = dòng "về mặc định"' }) versionDate!: string | null;
  @ApiProperty({ type: String, format: 'date' }) effectiveDate!: string;
  @ApiProperty({ type: String, nullable: true }) reason!: string | null;
  @ApiProperty() selectedByUsername!: string;
  @ApiProperty() selectedByName!: string;
  @ApiProperty({ type: String, format: 'date-time' }) selectedAt!: string;
}
