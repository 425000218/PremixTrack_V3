// DTO của PUT /materials/:id, PUT /suppliers/:id, PUT /factory-materials/:factoryId/:materialId/tracking (F02b; GV-05, GV-12).
// Chỉ đúng các trường web được sửa (BR-31, AC-02.01): trường khác (mã, tên, Category, Nhóm…) bị ValidationPipe từ chối → 400.
// DTO kiểm DẠNG; khoảng giá trị (số lẻ 0–3, lead time 0–365, PIC ≤ 100) kiểm ở domain catalogRules.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString } from 'class-validator';

export class UpdateMaterialDto {
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 100, description: 'Người phụ trách; trống = xóa' })
  @IsOptional()
  @IsString({ message: 'Phải là chuỗi' })
  pic?: string | null;

  @ApiProperty({ minimum: 0, maximum: 3, description: 'Số chữ số lẻ khi hiển thị lượng' })
  @IsNumber({}, { message: 'Số nguyên 0–3' })
  displayDecimals: number;
}

export class UpdateSupplierDto {
  @ApiProperty({ type: Number, nullable: true, minimum: 0, maximum: 365, description: 'Lead time ngày; null = chưa có (bắt buộc có trường)' })
  @IsOptional()
  @IsNumber({}, { message: 'Số nguyên 0–365 hoặc để trống' })
  leadTimeDays: number | null;
}

export class UpdateSupplierShortNameDto {
  @ApiProperty({ type: String, nullable: true, maxLength: 30, description: 'Tên viết tắt NCC; rỗng hoặc null = xóa (bắt buộc có trường)' })
  @IsOptional()
  @IsString({ message: 'Phải là chuỗi' })
  shortName: string | null;
}

export class SetTrackingDto {
  @ApiProperty({ description: 'true = theo dõi, false = ngừng theo dõi (cặp ẩn khỏi vị thế, dữ liệu đã nạp vẫn giữ)' })
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isTracked: boolean;

  @ApiPropertyOptional({
    description: 'BR-52: bắt buộc true khi tắt theo dõi cặp còn PO Pending (tổng còn lại ở ngày chốt mới nhất > 0); thiếu → 409, không ghi gì',
  })
  @IsOptional()
  @IsBoolean({ message: 'Phải là true hoặc false' })
  confirmDeactivate?: boolean;
}

export class MaterialAttributesView {
  @ApiProperty() materialId: number;
  @ApiProperty({ type: String, nullable: true }) pic: string | null;
  @ApiProperty({ minimum: 0, maximum: 3 }) displayDecimals: number;
}

export class SupplierLeadTimeView {
  @ApiProperty() supplierId: number;
  @ApiProperty({ type: Number, nullable: true }) leadTimeDays: number | null;
}

export class SupplierShortNameView {
  @ApiProperty() supplierId: number;
  @ApiProperty({ type: String, nullable: true }) shortName: string | null;
}

export class TrackingView {
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty() isTracked: boolean;
}
