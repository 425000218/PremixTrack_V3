// DTO của GET /transfers và GET /transfers/:transferNumber (plan TASK-TO §6). Chỉ đọc (BR-46), không có DTO ghi.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { MATERIAL_GROUPS, type MaterialGroup } from '../../master-data/ports.js';
import { TRANSFER_STATUSES, type TransferStatus } from '../domain/transferStatus.js';
import { TRANSFER_SORT_COLUMNS } from '../ports.js';

const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const sortMessage = { message: `Chỉ sắp xếp theo: ${TRANSFER_SORT_COLUMNS.join(', ')}` };

export class ListTransfersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TRANSFER_SORT_COLUMNS, default: 'transferNumber', description: 'Mặc định: số TO giảm dần' })
  @IsOptional()
  @IsIn(TRANSFER_SORT_COLUMNS as unknown as string[], sortMessage)
  declare sort?: string;

  @ApiPropertyOptional({ enum: TRANSFER_STATUSES, description: 'Trạng thái gốc của dòng TO (Created, Shipped, Received)' })
  @IsOptional()
  @IsIn(TRANSFER_STATUSES as unknown as string[], { message: `Trạng thái chỉ là: ${TRANSFER_STATUSES.join(', ')}` })
  status?: TransferStatus;

  @ApiPropertyOptional({ description: 'Id nhà máy kho đi' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fromFactoryId?: number;

  @ApiPropertyOptional({ description: 'Id nhà máy kho đến' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  toFactoryId?: number;

  @ApiPropertyOptional({ description: 'Id nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;

  @ApiPropertyOptional({ description: 'Category, khớp đúng (GET /materials/categories)' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ enum: MATERIAL_GROUPS })
  @IsOptional()
  @IsIn(MATERIAL_GROUPS as unknown as string[], { message: `Nhóm chỉ là: ${MATERIAL_GROUPS.join(', ')}` })
  materialGroup?: MaterialGroup;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày xuất từ (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'shippedFrom phải là ngày YYYY-MM-DD' })
  shippedFrom?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày xuất đến (YYYY-MM-DD)' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'shippedTo phải là ngày YYYY-MM-DD' })
  shippedTo?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'true: chỉ TO đang đi đường tại ngày chốt mới nhất (BR-43)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  inTransitOnly?: boolean;
}

export class TransferLineView {
  @ApiProperty() transferId: number;
  @ApiProperty() transferNumber: string;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() category: string;
  @ApiProperty({ enum: MATERIAL_GROUPS }) materialGroup: string;
  @ApiProperty() fromFactoryId: number;
  @ApiProperty() fromFactoryCode: string;
  @ApiProperty() toFactoryId: number;
  @ApiProperty() toFactoryCode: string;
  @ApiProperty({ enum: TRANSFER_STATUSES }) transferStatus: string;
  @ApiProperty({ enum: ['NOT_SHIPPED', 'IN_TRANSIT', 'RECEIVED'] }) displayStatus: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) shippedDate: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) receivedDate: string | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Số ngày đã đi đường; null khi không đi đường' }) transitAgeDays: number | null;
  @ApiProperty({ description: 'BR-44: đi đường từ N ngày trở lên' }) longTransit: boolean;
  @ApiProperty() transferQtyKg: number;
  @ApiProperty() shippedQtyKg: number;
  @ApiProperty() receivedQtyKg: number;
  @ApiProperty({ description: 'Lần nạp gần nhất ghi dòng này' }) batchId: number;
  @ApiProperty({ type: String, format: 'date' }) batchSnapshotDate: string;
  @ApiProperty({ type: String, format: 'date-time' }) batchImportedAt: string;
}

export class TransferDetailView {
  @ApiProperty() transferNumber: string;
  @ApiProperty() fromFactoryId: number;
  @ApiProperty() fromFactoryCode: string;
  @ApiProperty() toFactoryId: number;
  @ApiProperty() toFactoryCode: string;
  @ApiProperty({ enum: ['NOT_SHIPPED', 'IN_TRANSIT', 'RECEIVED', 'PARTIAL'] }) displayStatus: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) snapshotDate: string | null;
  @ApiProperty({ type: [TransferLineView] }) lines: TransferLineView[];
}
