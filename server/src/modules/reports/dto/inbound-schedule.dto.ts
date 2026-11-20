// DTO của GET /reports/inbound-schedule (R1 Lịch nhập, M15 mục 3; AC-RPT-01.7). Chỉ đọc; tham số lạ bị ValidationPipe từ chối (400).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { INBOUND_SORT_COLUMNS } from '../domain/inboundSchedule.js';
import { ReportRangeQueryDto } from './report-query.dto.js';

export const INBOUND_SOURCE_TYPES = ['SUPPLIER', 'INTERNAL'] as const;

export class InboundScheduleQueryDto extends ReportRangeQueryDto {
  @ApiPropertyOptional({ enum: INBOUND_SORT_COLUMNS, default: 'period' })
  @IsOptional()
  @IsIn(INBOUND_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${INBOUND_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Nhà cung cấp; có giá trị thì chỉ còn dòng NCC' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  supplierId?: number;

  @ApiPropertyOptional({ enum: INBOUND_SOURCE_TYPES, description: 'Loại nguồn: NCC hoặc nội bộ (điều chuyển)' })
  @IsOptional()
  @IsIn(INBOUND_SOURCE_TYPES as unknown as string[], { message: `Loại nguồn chỉ là: ${INBOUND_SOURCE_TYPES.join(', ')}` })
  sourceType?: (typeof INBOUND_SOURCE_TYPES)[number];
}

export class ReportPeriodView {
  @ApiProperty({ example: '2026-11-16' }) key!: string;
  @ApiProperty({ example: '16/11 – 22/11/2026' }) label!: string;
  @ApiProperty({ format: 'date' }) start!: string;
  @ApiProperty({ format: 'date' }) end!: string;
  @ApiProperty({ description: 'Khoảng cắt ngang kỳ (BR-74)' }) partial!: boolean;
}

export class ReportSeriesView {
  @ApiProperty({ example: 'supplierReceived' }) key!: string;
  @ApiProperty({ example: 'NCC đã nhận' }) label!: string;
}

export class ReportPointView {
  @ApiProperty({ description: 'Khóa kỳ' }) period!: string;
  @ApiProperty({ description: 'Khóa chuỗi' }) series!: string;
  @ApiProperty({ description: 'kg' }) value!: number;
}

export class ReportChartSummaryView {
  @ApiProperty({ nullable: true, type: String }) maxPeriod!: string | null;
  @ApiProperty({ nullable: true, type: Number }) maxValue!: number | null;
  @ApiProperty() total!: number;
}

export class ReportChartView {
  @ApiProperty({ type: [ReportPeriodView] }) periods!: ReportPeriodView[];
  @ApiProperty({ type: [ReportSeriesView] }) series!: ReportSeriesView[];
  @ApiProperty({ type: [ReportPointView] }) points!: ReportPointView[];
  @ApiProperty({ type: ReportChartSummaryView, description: 'Tính trên toàn bộ dòng sau lọc, không theo trang' }) summary!: ReportChartSummaryView;
}

export class ReportRangeView {
  @ApiProperty({ format: 'date' }) from!: string;
  @ApiProperty({ format: 'date' }) to!: string;
  @ApiProperty({ enum: ['day', 'week', 'month'] }) granularity!: string;
}

export class InboundScheduleRowView {
  @ApiProperty({ example: '2026-11-16' }) periodKey!: string;
  @ApiProperty({ example: '16/11 – 22/11/2026' }) periodLabel!: string;
  @ApiProperty() periodPartial!: boolean;
  @ApiProperty() factoryId!: number;
  @ApiProperty({ example: 'BD' }) factoryCode!: string;
  @ApiProperty({ nullable: true, type: String }) factoryName!: string | null;
  @ApiProperty({ enum: INBOUND_SOURCE_TYPES }) sourceType!: string;
  @ApiProperty({ description: 'Id NCC hoặc id nhà máy bên kia' }) sourceId!: number;
  @ApiProperty() sourceCode!: string;
  @ApiProperty({ nullable: true, type: String }) sourceName!: string | null;
  @ApiProperty({ description: 'Kế hoạch giao ngày ≤ ngày chốt (chỉ NCC)' }) plannedToSnapshotKg!: number;
  @ApiProperty() receivedKg!: number;
  @ApiProperty({ nullable: true, type: Number, description: 'Đã nhận − kế hoạch đến C; null với dòng nội bộ' }) diffKg!: number | null;
  @ApiProperty({ description: 'Dự kiến sau ngày chốt (kế hoạch NCC, TO đang đi, TO Created, đề nghị SENT)' }) expectedAfterSnapshotKg!: number;
  @ApiProperty() totalInboundKg!: number;
  @ApiProperty() internalShippedKg!: number;
}

export class InboundScheduleView {
  @ApiProperty({ format: 'date', nullable: true, type: String, description: 'Ngày chốt C; phiếu nhận cập nhật đến ngày này' }) snapshotDate!: string | null;
  @ApiProperty({ type: ReportRangeView }) range!: ReportRangeView;
  @ApiProperty({ description: 'Tổng RemainingQtyKg bản PO Pending ngày chốt (ô "PO còn lại", chi tiết ở tab Theo dõi PO)' }) poRemainingKg!: number;
  @ApiProperty({ type: ReportChartView }) chart!: ReportChartView;
  @ApiProperty({ type: [InboundScheduleRowView], description: 'Các dòng của trang; meta ở gói phản hồi' }) rows!: InboundScheduleRowView[];
}
