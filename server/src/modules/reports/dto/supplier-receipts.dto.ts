// DTO của GET /reports/supplier-receipts (R2, M15 mục 3, US-RPT-02): query kế thừa DTO chung, thêm `supplierId`, giới hạn `sort`;
// lớp View cho Swagger (GV-12). Chỉ đọc, không có DTO ghi.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { SUPPLIER_RECEIPT_SORT_COLUMNS } from '../domain/supplierReceipts.js';
import { ReportRangeQueryDto } from './report-query.dto.js';

export class SupplierReceiptsQueryDto extends ReportRangeQueryDto {
  @ApiPropertyOptional({ enum: SUPPLIER_RECEIPT_SORT_COLUMNS, description: 'Mặc định: kỳ tăng dần, kg giảm dần' })
  @IsOptional()
  @IsIn(SUPPLIER_RECEIPT_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${SUPPLIER_RECEIPT_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Nhà cung cấp' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  supplierId?: number;
}

export class ReportRangeView {
  @ApiProperty({ format: 'date', example: '2026-09-28' }) from!: string;
  @ApiProperty({ format: 'date', example: '2026-11-18' }) to!: string;
  @ApiProperty({ enum: ['day', 'week', 'month'] }) granularity!: string;
}

export class ReportPeriodView {
  @ApiProperty({ example: '2026-11-16', description: 'Ngày (YYYY-MM-DD), tuần = Thứ 2 (YYYY-MM-DD), tháng (YYYY-MM)' }) key!: string;
  @ApiProperty({ example: '16/11 – 22/11/2026' }) label!: string;
  @ApiProperty({ example: '2026-11-16' }) start!: string;
  @ApiProperty({ example: '2026-11-22' }) end!: string;
  @ApiProperty({ description: 'Kỳ bị khoảng cắt ngang (BR-74)' }) partial!: boolean;
}

export class ReportSeriesView {
  @ApiProperty({ example: 'VL00001', description: 'Mã NCC; "__other__" = nhóm Khác (BR-77)' }) key!: string;
  @ApiProperty({ example: 'Công ty A' }) label!: string;
}

export class ReportPointView {
  @ApiProperty({ example: '2026-11-16' }) period!: string;
  @ApiProperty({ example: 'VL00001' }) series!: string;
  @ApiProperty({ example: 9500 }) value!: number;
}

export class ReportChartSummaryView {
  @ApiProperty({ nullable: true, type: String, example: '2026-11-16' }) maxPeriod!: string | null;
  @ApiProperty({ nullable: true, type: Number, example: 11500 }) maxValue!: number | null;
  @ApiProperty({ example: 15500 }) total!: number;
}

export class ReportChartView {
  @ApiProperty({ type: [ReportPeriodView] }) periods!: ReportPeriodView[];
  @ApiProperty({ type: [ReportSeriesView] }) series!: ReportSeriesView[];
  @ApiProperty({ type: [ReportPointView] }) points!: ReportPointView[];
  @ApiProperty({ type: ReportChartSummaryView, description: 'Tính trên toàn bộ dòng sau lọc, không đổi khi đổi trang' }) summary!: ReportChartSummaryView;
}

export class SupplierReceiptRowView {
  @ApiProperty({ example: '2026-11-16' }) periodKey!: string;
  @ApiProperty({ example: '16/11 – 22/11/2026' }) periodLabel!: string;
  @ApiProperty() partial!: boolean;
  @ApiProperty() supplierId!: number;
  @ApiProperty({ example: 'VL00001' }) supplierCode!: string;
  @ApiProperty() supplierName!: string;
  @ApiProperty() factoryId!: number;
  @ApiProperty({ example: 'BD' }) factoryCode!: string;
  @ApiProperty({ nullable: true, type: String }) factoryName!: string | null;
  @ApiProperty() materialId!: number;
  @ApiProperty({ example: '3302060' }) materialCode!: string;
  @ApiProperty() materialName!: string;
  @ApiProperty({ example: 9500, description: 'Tổng kg đã nhận trong kỳ' }) receivedQtyKg!: number;
  @ApiProperty({ example: 2, description: 'Số phiếu nhận khác nhau trong kỳ' }) receiptCount!: number;
}

export class SupplierReceiptsView {
  @ApiProperty({ type: ReportRangeView }) range!: ReportRangeView;
  @ApiProperty({ type: ReportChartView }) chart!: ReportChartView;
  @ApiProperty({ type: [SupplierReceiptRowView], description: 'Dòng của trang hiện tại (đã sắp xếp)' }) rows!: SupplierReceiptRowView[];
}
