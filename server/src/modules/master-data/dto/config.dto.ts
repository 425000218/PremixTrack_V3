// DTO của GET/PUT /config/system, GET/PUT/DELETE /config/thresholds (F02b; GV-05 class-validator, GV-12 Swagger).
// DTO chỉ kiểm DẠNG dữ liệu (số, chuỗi) và từ chối trường lạ; khoảng giá trị và thứ tự ngưỡng kiểm ở domain (systemConfigRules,
// fullSystemConfig, thresholdRules) để có một nơi duy nhất (G3).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, MaxLength, Min, IsInt, IsIn } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { PO_AGE_REFERENCES } from '../domain/thresholds.js';
import { THRESHOLD_SORT_COLUMNS } from '../ports.js';

const num = { message: 'Phải là số' };

export class UpdateSystemConfigDto {
  @ApiProperty({ minimum: 20, maximum: 31, description: 'Số ngày chuẩn của một tháng (BR-05)' }) @IsNumber({}, num) standardMonthDays: number;
  @ApiProperty({ description: 'Critical, ngày. BR-12: Critical < Warning < Overstock ≤ OverstockLowUsage' }) @IsNumber({}, num) criticalDays: number;
  @ApiProperty() @IsNumber({}, num) warningDays: number;
  @ApiProperty() @IsNumber({}, num) overstockDays: number;
  @ApiProperty({ description: 'Overstock của NL dùng ít' }) @IsNumber({}, num) overstockDaysLowUsage: number;
  @ApiProperty({ description: 'Dưới mức kg/tháng này là NL dùng ít' }) @IsNumber({}, num) lowUsageKgPerMonth: number;
  @ApiProperty() @IsNumber({}, num) minActiveDays: number;
  @ApiProperty() @IsNumber({}, num) actualWindowDays: number;
  @ApiProperty({ description: 'BR-19c: ngưỡng tuổi PO trễ hạn nhận, tháng 1–24' }) @IsNumber({}, num) poLateMonths: number;
  @ApiProperty({ enum: PO_AGE_REFERENCES }) @IsString({ message: 'Phải là chuỗi' }) poAgeReference: string;
  @ApiProperty({ description: 'BR-36a: N chung, 1–365' }) @IsNumber({}, num) deliveryDays: number;
  @ApiProperty({ description: 'BR-36a: lượng mặc định một lần giao hàng xá, kg' }) @IsNumber({}, num) bulkDeliveryKg: number;
  @ApiProperty({ description: 'BR-49: tồn không phát sinh từ N ngày' }) @IsNumber({}, num) unusedStockDays: number;
  @ApiProperty({ description: 'BR-50' }) @IsNumber({}, num) reorderCoverDays: number;
  @ApiProperty({ description: 'BR-51, %' }) @IsNumber({}, num) usageDeviationPct: number;
  @ApiProperty({ description: 'BR-48: dữ liệu cũ khi quá số ngày này' }) @IsNumber({}, num) staleDataDays: number;
  @ApiProperty({ description: 'BR-44: TO đi đường từ N ngày thì gắn cờ, 1–365' }) @IsNumber({}, num) transitAlertDays: number;
  @ApiPropertyOptional({ minimum: 0, maximum: 30, description: 'BR-64 (F09): số ngày vận chuyển điều chuyển chung, cộng vào ngày cần hàng mặc định của đề nghị điều chuyển. Bỏ trống = giữ giá trị hiện tại; ngoài 0–30 → 400' })
  @IsOptional()
  @IsNumber({}, num)
  transferLeadDays?: number;
}

export class SystemConfigView extends UpdateSystemConfigDto {
  @ApiProperty({ minimum: 0, maximum: 30, description: 'BR-64 (F09): số ngày vận chuyển điều chuyển chung' }) declare transferLeadDays: number;
  @ApiProperty({ type: String, nullable: true, description: 'Tên đăng nhập người sửa gần nhất' }) updatedByName: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) updatedAt: string | null;
}

export class ListThresholdsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: THRESHOLD_SORT_COLUMNS, default: 'factoryCode' })
  @IsOptional()
  @IsIn(THRESHOLD_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${THRESHOLD_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Ngoài phạm vi nhà máy được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;
}

/** Ghi đè của một cặp: số hoặc null/bỏ trống = dùng mặc định. Cần ít nhất một giá trị (domain). */
export class UpsertThresholdDto {
  @ApiPropertyOptional({ type: Number, nullable: true, description: 'BR-12a: > Critical chung, < Overstock hiệu lực' })
  @IsOptional()
  @IsNumber({}, num)
  warningDays?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, description: 'BR-12a: > Warning hiệu lực' })
  @IsOptional()
  @IsNumber({}, num)
  overstockDays?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0, maximum: 365, description: 'BR-35: số ngày an toàn' })
  @IsOptional()
  @IsNumber({}, num)
  safetyDays?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, maximum: 365, description: 'BR-36a: N riêng' })
  @IsOptional()
  @IsNumber({}, num)
  deliveryDays?: number | null;

  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 1, description: 'BR-36a: định mức một chuyến, kg. Lớn hơn nhu cầu tháng → cảnh báo mềm BR-12c, vẫn lưu' })
  @IsOptional()
  @IsNumber({}, num)
  deliveryQtyKg?: number | null;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 250 })
  @IsOptional()
  @IsString({ message: 'Phải là chuỗi' })
  @MaxLength(250, { message: 'Chuỗi tối đa 250 ký tự' })
  note?: string | null;
}

export class ThresholdView {
  @ApiProperty() thresholdId: number;
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ type: Number, nullable: true }) warningDays: number | null;
  @ApiProperty({ type: Number, nullable: true }) overstockDays: number | null;
  @ApiProperty({ type: Number, nullable: true }) safetyDays: number | null;
  @ApiProperty({ type: Number, nullable: true }) deliveryDays: number | null;
  @ApiProperty({ type: Number, nullable: true }) deliveryQtyKg: number | null;
  @ApiProperty({ type: String, nullable: true }) note: string | null;
  @ApiProperty({ type: String, nullable: true }) updatedByName: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) updatedAt: string | null;
}

export class DeliveryQtyWarningView {
  @ApiProperty({ example: 'DELIVERY_QTY_OVER_MONTHLY_DEMAND' }) code: string;
  @ApiProperty() deliveryQtyKg: number;
  @ApiProperty({ description: 'Nhu cầu tháng hiệu lực, kg' }) monthlyDemandKg: number;
  @ApiProperty({ enum: ['DEMAND_OVERRIDE', 'FORECAST'] }) source: string;
  @ApiProperty() message: string;
}

export class UpsertThresholdResultView {
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ type: () => UpsertThresholdDto }) values: UpsertThresholdDto;
  @ApiProperty({ type: () => [DeliveryQtyWarningView], description: 'Cảnh báo mềm BR-12c; mảng rỗng khi không có' }) warnings: DeliveryQtyWarningView[];
}
