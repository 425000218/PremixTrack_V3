// DTO của GET /reports/po-tracking và /reports/po-tracking/suppliers (R5, M15 mục 3, US-RPT-05). Chỉ đọc; tham số lạ bị ValidationPipe
// từ chối (400). Ngày chốt `snapshotDate` bỏ trống = ngày chốt mới nhất C; khoảng xu hướng kiểm ở service (tối đa 92 ngày, BR-74).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { PO_SORT_COLUMNS, PO_SUMMARY_SORT_COLUMNS } from '../domain/poTracking.js';
import { ReportChartView } from './supplier-receipts.dto.js';

/** Query "true" / "false" → boolean; giá trị khác giữ nguyên để IsBoolean báo lỗi. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const dateMessage = (field: string) => ({ message: `${field} phải là ngày YYYY-MM-DD` });

class PoSnapshotQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt S (bản PO Pending); bỏ trống = ngày chốt mới nhất. Không có bản → 404' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('snapshotDate'))
  snapshotDate?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Nhà máy; ngoài phạm vi được giao → 403 (BR-75)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;
}

export class PoTrackingQueryDto extends PoSnapshotQueryDto {
  @ApiPropertyOptional({ enum: PO_SORT_COLUMNS, description: 'Mặc định: ngày tạo tăng dần (PO cũ trước); `age` sắp theo ngày tạo' })
  @IsOptional()
  @IsIn(PO_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${PO_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Đầu khoảng xu hướng; bỏ trống = 30 ngày trước S' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('trendFrom'))
  trendFrom?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Cuối khoảng xu hướng; bỏ trống = S. Khoảng tối đa 92 ngày' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('trendTo'))
  trendTo?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Nhà cung cấp' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  supplierId?: number;

  @ApiPropertyOptional({ minimum: 1, description: 'Nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;

  @ApiPropertyOptional({ type: Boolean, description: 'true = chỉ PO trễ (BR-19c)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'onlyLate phải là true hoặc false' })
  onlyLate?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'true = chỉ dòng có phần chưa có lịch > 0 (BR-80)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'onlyUnscheduled phải là true hoặc false' })
  onlyUnscheduled?: boolean;
}

export class PoSupplierSummaryQueryDto extends PoSnapshotQueryDto {
  @ApiPropertyOptional({ enum: PO_SUMMARY_SORT_COLUMNS, description: 'Mặc định: còn lại giảm dần' })
  @IsOptional()
  @IsIn(PO_SUMMARY_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${PO_SUMMARY_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;
}

export class PoTrendRangeView {
  @ApiProperty({ format: 'date', example: '2026-10-19' }) from!: string;
  @ApiProperty({ format: 'date', example: '2026-11-18' }) to!: string;
}

export class PoTrackingRowView {
  @ApiProperty({ example: 'PO-0001' }) poNumber!: string;
  @ApiProperty({ enum: ['PO', 'PAG'] }) docType!: string;
  @ApiProperty() factoryId!: number;
  @ApiProperty({ example: 'BD' }) factoryCode!: string;
  @ApiProperty({ nullable: true, type: String }) factoryName!: string | null;
  @ApiProperty() supplierId!: number;
  @ApiProperty({ example: 'VL00001' }) supplierCode!: string;
  @ApiProperty() supplierName!: string;
  @ApiProperty() materialId!: number;
  @ApiProperty({ example: '3302060' }) materialCode!: string;
  @ApiProperty() materialName!: string;
  @ApiProperty({ nullable: true, type: String, format: 'date', description: 'Ngày tạo PO = cột DeliveryDate (BR-19c)' }) createdDate!: string | null;
  @ApiProperty({ nullable: true, type: Number, example: 3, description: 'Tuổi PO: số tháng đủ; null = không có ngày tạo hoặc sau mốc' }) ageMonths!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: 8, description: 'Tuổi PO: số ngày lẻ sau các tháng đủ' }) ageDays!: number | null;
  @ApiProperty({ description: 'PO trễ: còn lại > 0 và tuổi ≥ PoLateMonths (BR-19c)' }) late!: boolean;
  @ApiProperty({ example: 8000 }) orderedQtyKg!: number;
  @ApiProperty({ example: 3000 }) receivedQtyKg!: number;
  @ApiProperty({ example: 5000 }) remainingQtyKg!: number;
  @ApiProperty({ example: 2000, description: 'Tổng kế hoạch giao có ngày sau ngày chốt S' }) plannedAfterKg!: number;
  @ApiProperty({ example: 3000, description: 'max(0, còn lại − kế hoạch sau S) (BR-80)' }) unscheduledKg!: number;
  @ApiProperty({ description: 'Kế hoạch sau S vượt phần còn lại của PO' }) planExceedsPo!: boolean;
}

export class PoTrackingView {
  @ApiProperty({ nullable: true, type: String, format: 'date', example: '2026-11-18', description: 'Ngày chốt S đã dùng; null = chưa nạp PO Pending' }) snapshotDate!: string | null;
  @ApiProperty({ format: 'date', example: '2026-11-18', description: 'Mốc tính tuổi PO: ngày chốt hoặc hôm nay theo PoAgeReference' }) refDate!: string;
  @ApiProperty({ type: PoTrendRangeView }) trendRange!: PoTrendRangeView;
  @ApiProperty({ type: ReportChartView, description: 'Xu hướng "PO còn lại" theo NCC, kỳ ngày chỉ ở ngày có bản PO Pending; quá 8 NCC gộp "Khác" (BR-77)' }) chart!: ReportChartView;
  @ApiProperty({ type: [PoTrackingRowView], description: 'Dòng của trang hiện tại (đã lọc, sắp xếp)' }) rows!: PoTrackingRowView[];
}

export class PoSupplierSummaryRowView {
  @ApiProperty() supplierId!: number;
  @ApiProperty({ example: 'VL00001' }) supplierCode!: string;
  @ApiProperty() supplierName!: string;
  @ApiProperty({ example: 2 }) poCount!: number;
  @ApiProperty({ example: 6000 }) remainingQtyKg!: number;
  @ApiProperty({ example: 4000 }) unscheduledKg!: number;
  @ApiProperty({ example: 2 }) latePoCount!: number;
  @ApiProperty({ nullable: true, type: Number, example: 3, description: 'Tuổi của PO trễ cũ nhất (tháng); null = không có PO trễ' }) oldestLateMonths!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: 8 }) oldestLateDays!: number | null;
}

export class PoSupplierSummaryView {
  @ApiProperty({ nullable: true, type: String, format: 'date' }) snapshotDate!: string | null;
  @ApiProperty({ format: 'date' }) refDate!: string;
  @ApiProperty({ type: [PoSupplierSummaryRowView] }) rows!: PoSupplierSummaryRowView[];
}
