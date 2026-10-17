// DTO của GET /factories (GV-05, GV-12).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { FACTORY_SORT_COLUMNS, REGIONS, type Region } from '../ports.js';

const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export class ListFactoriesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: FACTORY_SORT_COLUMNS, default: 'factoryCode' })
  @IsOptional()
  @IsIn(FACTORY_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${FACTORY_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ enum: REGIONS })
  @IsOptional()
  @IsIn(REGIONS as unknown as string[])
  region?: Region;

  @ApiPropertyOptional({ type: Boolean })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isActive?: boolean;
}

export class FactoryView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty() warehouseCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty({ enum: REGIONS }) region: string;
  @ApiProperty({ type: String, nullable: true }) plantType: string | null;
  @ApiProperty() isActive: boolean;
}
