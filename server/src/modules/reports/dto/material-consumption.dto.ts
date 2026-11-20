// DTO của GET /reports/material-consumption (R3, M15 mục 3, US-RPT-03): query kế thừa DTO chung, thêm `category`, `materialGroup`,
// giới hạn `sort`; lớp View cho Swagger (GV-12). Chỉ đọc, không có DTO ghi.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CONSUMPTION_SORT_COLUMNS } from '../domain/materialConsumption.js';
import { ReportRangeQueryDto } from './report-query.dto.js';
import { ReportChartView, ReportRangeView } from './supplier-receipts.dto.js';

export class MaterialConsumptionQueryDto extends ReportRangeQueryDto {
  @ApiPropertyOptional({ enum: CONSUMPTION_SORT_COLUMNS, description: 'Mặc định: kỳ tăng dần, nhà máy, nguyên liệu' })
  @IsOptional()
  @IsIn(CONSUMPTION_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${CONSUMPTION_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ maxLength: 50, description: 'Phân loại nguyên liệu (Category), như bảng Vị thế' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ maxLength: 20, enum: ['Premix', 'Ngoài premix'], description: 'Nhóm nguyên liệu' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  materialGroup?: string;
}

export class ConsumptionRowView {
  @ApiProperty({ example: '2026-10-19' }) periodKey!: string;
  @ApiProperty({ example: '19/10 – 25/10/2026' }) periodLabel!: string;
  @ApiProperty() partial!: boolean;
  @ApiProperty() factoryId!: number;
  @ApiProperty({ example: 'BD' }) factoryCode!: string;
  @ApiProperty({ nullable: true, type: String }) factoryName!: string | null;
  @ApiProperty() materialId!: number;
  @ApiProperty({ example: '3302060' }) materialCode!: string;
  @ApiProperty() materialName!: string;
  @ApiProperty({ example: 'Vitamin' }) category!: string;
  @ApiProperty({ example: 'Premix' }) materialGroup!: string;
  @ApiProperty({ example: 102079, description: 'Tiêu hao kỳ = tổng tiêu hao ngày (BR-78)' }) consumedQtyKg!: number;
  @ApiProperty({ example: 3, description: 'Số ngày có tiêu hao > 0' }) runDays!: number;
  @ApiProperty({ example: 102079, description: 'MTD tại ngày chốt cuối kỳ' }) mtdQtyKg!: number;
  @ApiProperty({ nullable: true, type: Number, example: 300000, description: 'Dự báo tháng theo BR-55; null = không có hoặc bằng 0' }) forecastQtyKg!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: 34, description: 'MTD cuối kỳ ÷ dự báo × 100, 1 chữ số lẻ; null = không có dự báo' }) forecastPercent!: number | null;
  @ApiProperty({ description: 'Kỳ có ngày chốt gộp nhiều ngày (BR-78)' }) merged!: boolean;
  @ApiProperty({ nullable: true, type: String, example: '2026-10-01', description: 'Ngày 1 của tháng bị gộp ("gộp từ 01/10")' }) mergedFrom!: string | null;
}

export class MaterialConsumptionView {
  @ApiProperty({ nullable: true, type: String, example: '2026-11-18' }) snapshotDate!: string | null;
  @ApiProperty({ type: ReportRangeView }) range!: ReportRangeView;
  @ApiProperty({ type: ReportChartView, description: 'Mỗi nhà máy một đường; kỳ tháng thêm đường nét đứt dự báo (series.dashed)' }) chart!: ReportChartView;
  @ApiProperty({ type: [ConsumptionRowView], description: 'Dòng của trang hiện tại (đã sắp xếp)' }) rows!: ConsumptionRowView[];
}
