// DTO của GET /materials, /suppliers, /factory-materials (GV-05, GV-12). Danh mục chỉ xem, không có DTO ghi (BR-31, AC-02.01).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import {
  FACTORY_MATERIAL_SORT_COLUMNS,
  MATERIAL_GROUPS,
  MATERIAL_SORT_COLUMNS,
  SUPPLIER_SORT_COLUMNS,
  SUPPLIER_TYPES,
  type MaterialGroup,
  type SupplierType,
} from '../ports.js';

const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const sortMessage = (cols: readonly string[]) => ({ message: `Chỉ sắp xếp theo: ${cols.join(', ')}` });
const groupMessage = { message: `Nhóm chỉ là: ${MATERIAL_GROUPS.join(', ')}` };

export class ListMaterialsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: MATERIAL_SORT_COLUMNS, default: 'materialCode' })
  @IsOptional()
  @IsIn(MATERIAL_SORT_COLUMNS as unknown as string[], sortMessage(MATERIAL_SORT_COLUMNS))
  declare sort?: string;

  @ApiPropertyOptional({ description: 'Category, khớp đúng (lấy từ GET /materials/categories)' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ enum: MATERIAL_GROUPS })
  @IsOptional()
  @IsIn(MATERIAL_GROUPS as unknown as string[], groupMessage)
  materialGroup?: MaterialGroup;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isActive?: boolean;
}

export class ListSuppliersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SUPPLIER_SORT_COLUMNS, default: 'supplierCode' })
  @IsOptional()
  @IsIn(SUPPLIER_SORT_COLUMNS as unknown as string[], sortMessage(SUPPLIER_SORT_COLUMNS))
  declare sort?: string;

  @ApiPropertyOptional({ enum: SUPPLIER_TYPES })
  @IsOptional()
  @IsIn(SUPPLIER_TYPES as unknown as string[])
  supplierType?: SupplierType;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isActive?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'true = chỉ NCC chưa có tên viết tắt; false = chỉ NCC đã có (Q-130)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  missingShortName?: boolean;
}

export class ListFactoryMaterialsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FACTORY_MATERIAL_SORT_COLUMNS, default: 'factoryCode' })
  @IsOptional()
  @IsIn(FACTORY_MATERIAL_SORT_COLUMNS as unknown as string[], sortMessage(FACTORY_MATERIAL_SORT_COLUMNS))
  declare sort?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Ngoài phạm vi nhà máy được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Category của NL, khớp đúng' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ enum: MATERIAL_GROUPS })
  @IsOptional()
  @IsIn(MATERIAL_GROUPS as unknown as string[], groupMessage)
  materialGroup?: MaterialGroup;

  @ApiPropertyOptional({ type: Boolean, description: 'Đang theo dõi (web bật/tắt)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isTracked?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'Cặp còn dùng theo Master' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isActive?: boolean;
}

export class MaterialView {
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() category: string;
  @ApiProperty({ enum: MATERIAL_GROUPS }) materialGroup: string;
  @ApiProperty({ type: String, nullable: true }) packingSpec: string | null;
  @ApiProperty({ type: Number, nullable: true, description: 'kg mỗi bao; null = hàng xá' }) bagKg: number | null;
  @ApiProperty({ type: String, nullable: true }) itemType: string | null;
  @ApiProperty({ type: String, nullable: true }) pic: string | null;
  @ApiProperty({ minimum: 0, maximum: 3 }) displayDecimals: number;
  @ApiProperty() isActive: boolean;
}

export class SupplierView {
  @ApiProperty() supplierId: number;
  @ApiProperty() supplierCode: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ type: String, nullable: true }) vendorGroup: string | null;
  @ApiProperty({ type: String, nullable: true }) country: string | null;
  @ApiProperty({ enum: SUPPLIER_TYPES }) supplierType: string;
  @ApiProperty({ type: Number, nullable: true, description: 'null = chưa có' }) leadTimeDays: number | null;
  @ApiProperty() isActive: boolean;
  @ApiProperty({ type: String, nullable: true, maxLength: 30, description: 'Tên viết tắt (Q-130); null = chưa có' }) shortName: string | null;
}

export class FactoryMaterialView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() category: string;
  @ApiProperty({ enum: MATERIAL_GROUPS }) materialGroup: string;
  @ApiProperty() isTracked: boolean;
  @ApiProperty() isActive: boolean;
}
