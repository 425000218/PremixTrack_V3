// DTO của GET /reports/forecast-changes và /reports/forecast-changes/months (R4, M15 mục 3, US-RPT-04). Chỉ đọc; tham số lạ bị ValidationPipe
// từ chối (400). `periodMonth` dạng YYYY-MM, bỏ trống = tháng của ngày chốt C. Lớp View cho Swagger (GV-12).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { FORECAST_SORT_COLUMNS } from '../domain/forecastChanges.js';
import { ReportChartView } from './supplier-receipts.dto.js';

const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export class ForecastChangesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '2026-11', description: 'Tháng dự báo (YYYY-MM); bỏ trống = tháng của ngày chốt mới nhất' })
  @IsOptional()
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'periodMonth phải có dạng YYYY-MM' })
  periodMonth?: string;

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

  @ApiPropertyOptional({ type: Boolean, description: 'true = chỉ dòng khác phiên bản liền trước (phiên bản đầu của nhà máy không tính)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  changedOnly?: boolean;

  @ApiPropertyOptional({ enum: FORECAST_SORT_COLUMNS, description: 'Mặc định: phiên bản tăng dần, nhà máy, nguyên liệu' })
  @IsOptional()
  @IsIn(FORECAST_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${FORECAST_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;
}

export class ForecastMonthView {
  @ApiProperty({ example: '2026-11' }) periodMonth!: string;
  @ApiProperty({ example: 2, description: 'Số phiên bản (ngày lập file) khác nhau của tháng, trong phạm vi nhà máy được xem' }) versionCount!: number;
}

export class ForecastChangeRowView {
  @ApiProperty({ example: '2026-10-15' }) versionDate!: string;
  @ApiProperty() factoryId!: number;
  @ApiProperty({ example: 'BD' }) factoryCode!: string;
  @ApiProperty({ nullable: true, type: String }) factoryName!: string | null;
  @ApiProperty() materialId!: number;
  @ApiProperty({ example: '3302060' }) materialCode!: string;
  @ApiProperty() materialName!: string;
  @ApiProperty({ nullable: true, type: Number, example: 1200, description: 'null = nhà máy có file ở phiên bản này nhưng nguyên liệu không có dòng ("không có dự báo", BR-79)' }) forecastQtyKg!: number | null;
  @ApiProperty({ nullable: true, type: String, example: '2026-10-01', description: 'Phiên bản liền trước CỦA NHÀ MÁY; null ở phiên bản đầu' }) prevVersionDate!: string | null;
  @ApiProperty({ nullable: true, type: Number, example: 200 }) diffPrevKg!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: 20, description: 'Chênh ÷ bản trước × 100, 1 chữ số lẻ; null khi thiếu số hoặc bản trước bằng 0' }) diffPrevPct!: number | null;
  @ApiProperty({ nullable: true, type: String, example: '2026-10-01', description: 'Phiên bản đầu của nhà máy; null ở chính phiên bản đầu' }) firstVersionDate!: string | null;
  @ApiProperty({ nullable: true, type: Number, example: 200 }) diffFirstKg!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: 20 }) diffFirstPct!: number | null;
  @ApiProperty({ nullable: true, enum: ['DEFAULT', 'SELECTED'], type: String, description: 'Nhãn "đang dùng" (BR-55) chỉ khi tháng đang xem là tháng của ngày chốt; SELECTED = đã chọn file chốt' }) inUse!: 'DEFAULT' | 'SELECTED' | null;
  @ApiProperty({ description: 'Khác phiên bản liền trước (số khác, hoặc có/không có dòng khác nhau)' }) changed!: boolean;
}

export class ForecastChangesView {
  @ApiProperty({ example: '2026-11', description: 'Tháng đã dùng (mặc định tháng của ngày chốt)' }) periodMonth!: string;
  @ApiProperty({ nullable: true, type: String, example: '2026-11-18' }) snapshotDate!: string | null;
  @ApiProperty({ type: ReportChartView, description: 'Trục ngang là ngày lập phiên bản; mỗi nhà máy một đường (tổng nguyên liệu đang lọc)' }) chart!: ReportChartView;
  @ApiProperty({ type: [ForecastChangeRowView], description: 'Dòng của trang hiện tại (đã sắp xếp)' }) rows!: ForecastChangeRowView[];
}
