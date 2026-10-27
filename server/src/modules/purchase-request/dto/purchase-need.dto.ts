// DTO của /purchase-needs (F08b; GV-05 class-validator, GV-12 Swagger).
// DTO chỉ kiểm dạng dữ liệu; quy tắc (chỉ cặp, trạng thái đích CONVERTED hoặc DROPPED) service kiểm lại bằng domain/needRules.ts.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { NEED_STATUSES, NEED_TARGET_STATUSES, type NeedStatus } from '../domain/needRules.js';
import { NEED_SORT_COLUMNS } from '../ports.js';

export class ListNeedsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: NEED_SORT_COLUMNS, default: 'createdAt', description: 'Mặc định: dòng mới nhất trước' })
  @IsOptional()
  @IsIn(NEED_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${NEED_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ enum: NEED_STATUSES, description: 'WAITING (chờ), CONVERTED (đã chuyển), DROPPED (bỏ)' })
  @IsOptional()
  @IsIn(NEED_STATUSES as unknown as string[], { message: `Trạng thái chỉ là: ${NEED_STATUSES.join(', ')}` })
  status?: NeedStatus;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;
}

export class AddNeedDto {
  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'factoryId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'factoryId bắt buộc, số nguyên dương' })
  factoryId: number;

  @ApiProperty({ minimum: 1 })
  @IsInt({ message: 'materialId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'materialId bắt buộc, số nguyên dương' })
  materialId: number;
}

export class ChangeNeedStatusDto {
  @ApiProperty({ enum: NEED_TARGET_STATUSES, description: 'CONVERTED (đã chuyển) hoặc DROPPED (bỏ); chỉ dòng WAITING đổi được' })
  @IsString({ message: `status bắt buộc, một trong ${NEED_TARGET_STATUSES.join(', ')}` })
  status: string;
}

/** Một dòng danh sách cần mua trả ra API. */
export class PurchaseNeedView {
  @ApiProperty() needId: number;
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày chốt đã dùng để tính lượng thiếu' }) snapshotDate: string;
  @ApiProperty({ description: 'Lượng thiếu (kg nguyên, làm tròn lên) tới hết 28 ngày dự phóng + mức an toàn' }) shortageKg: number;
  @ApiProperty({ enum: NEED_STATUSES }) needStatus: string;
  @ApiProperty() createdByName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
}
