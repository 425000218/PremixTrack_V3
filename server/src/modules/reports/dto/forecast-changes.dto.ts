// DTO của GET /reports/forecast-changes (R4, M15 mục 3, US-RPT-04; làm lại 25/11/2026, Q-131). Chỉ đọc; tham số lạ bị ValidationPipe từ chối (400).
// `versions` là các ngày nạp YYYY-MM-DD cách nhau dấu phẩy (bỏ trống = 6 lần gần nhất). Lớp View cho Swagger (GV-12).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, MaxLength, Min, Validate, ValidatorConstraint, type ValidatorConstraintInterface } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { FORECAST_SORT_COLUMNS, isForecastSortColumn } from '../domain/forecastChanges.js';

const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
const ISO_DATE = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
const MAX_VERSIONS = 60;

@ValidatorConstraint({ name: 'forecastVersionList', async: false })
class ForecastVersionList implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    if (typeof value !== 'string') return false;
    const list = value
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s !== '');
    return list.length <= MAX_VERSIONS && list.every((d) => ISO_DATE.test(d));
  }
  defaultMessage(): string {
    return `versions phải là các ngày YYYY-MM-DD cách nhau dấu phẩy (tối đa ${MAX_VERSIONS})`;
  }
}

@ValidatorConstraint({ name: 'forecastSortColumn', async: false })
class ForecastSortColumnRule implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return typeof value === 'string' && isForecastSortColumn(value);
  }
  defaultMessage(): string {
    return `Chỉ sắp xếp theo: ${FORECAST_SORT_COLUMNS.join(', ')} hoặc date:YYYY-MM-DD`;
  }
}

export class ForecastChangesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ example: '2026-11-06,2026-10-30', description: 'Các lần nạp hiển thị (YYYY-MM-DD, cách nhau dấu phẩy); bỏ trống = 6 lần gần nhất; cần ít nhất 2' })
  @IsOptional()
  @Validate(ForecastVersionList)
  versions?: string;

  @ApiPropertyOptional({ example: '2026-11-06', description: 'Bản mới (mặc định lần nạp mới nhất đang hiển thị); phải sau bản trước' })
  @IsOptional()
  @Matches(ISO_DATE, { message: 'newVersion phải có dạng YYYY-MM-DD' })
  newVersion?: string;

  @ApiPropertyOptional({ example: '2026-10-30', description: 'Bản trước (mặc định lần nạp hiển thị ngay sau bản mới)' })
  @IsOptional()
  @Matches(ISO_DATE, { message: 'oldVersion phải có dạng YYYY-MM-DD' })
  oldVersion?: string;

  @ApiPropertyOptional({ minimum: 1, description: 'Nhà máy; ngoài phạm vi được giao → 403 (BR-75)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ minimum: 1, description: 'Nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;

  @ApiPropertyOptional({ enum: ['Premix', 'Ngoài premix'], description: 'Nhóm nguyên liệu (dim_Material.MaterialGroup)' })
  @IsOptional()
  @IsIn(['Premix', 'Ngoài premix'], { message: 'materialGroup chỉ nhận Premix hoặc Ngoài premix' })
  materialGroup?: string;

  @ApiPropertyOptional({ description: 'Loại nguyên liệu (dim_Material.Category)' })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'true = chỉ dòng có chênh khác 0 giữa bản mới và bản trước' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  changedOnly?: boolean;

  @ApiPropertyOptional({ type: Boolean, description: 'true = chỉ dòng giảm (bản mới thấp hơn bản trước)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  decreasedOnly?: boolean;

  @ApiPropertyOptional({ description: `Cột: ${FORECAST_SORT_COLUMNS.join(', ')} hoặc date:YYYY-MM-DD (cột một lần nạp). Mặc định nhà máy rồi mã nguyên liệu` })
  @IsOptional()
  @Validate(ForecastSortColumnRule)
  declare sort?: string;
}

export class ForecastVersionView {
  @ApiProperty({ example: '2026-11-06' }) versionDate!: string;
  @ApiProperty({ example: '2026-11', description: 'Tháng dự báo sớm nhất trong lần nạp' }) periodMonth!: string;
}

export class ForecastCompareView {
  @ApiProperty({ example: '2026-11-06' }) newVersion!: string;
  @ApiProperty({ example: '2026-10-30' }) oldVersion!: string;
}

export class ForecastComparisonView {
  @ApiProperty({ nullable: true, type: Number, example: 1018 }) newKg!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: 1095 }) oldKg!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: -77, description: 'mới − trước (ô trống như 0); null khi cả hai trống' }) diffKg!: number | null;
  @ApiProperty({ nullable: true, type: Number, example: -7, description: 'chênh ÷ trước × 100, 1 chữ số lẻ; null khi trước bằng 0 hoặc trống' }) pct!: number | null;
  @ApiProperty({ description: 'Trước bằng 0 hoặc trống mà mới > 0 (chip "Mới")' }) isNew!: boolean;
  @ApiProperty({ nullable: true, enum: ['UP', 'DOWN', 'FLAT'], type: String }) direction!: 'UP' | 'DOWN' | 'FLAT' | null;
}

export class ForecastCompareRowView {
  @ApiProperty() factoryId!: number;
  @ApiProperty({ example: 'BD' }) factoryCode!: string;
  @ApiProperty({ nullable: true, type: String }) factoryName!: string | null;
  @ApiProperty() materialId!: number;
  @ApiProperty({ example: '3300350' }) materialCode!: string;
  @ApiProperty() materialName!: string;
  @ApiProperty({ example: 'Premix' }) materialGroup!: string;
  @ApiProperty({ example: 'Vitamin' }) category!: string;
  @ApiProperty({ type: [Number], description: 'Số dự báo (kg) theo từng lần nạp, cùng thứ tự `selected` (mới nhất trước); null = lần nạp không có dòng này (không nội suy)' }) cells!: (number | null)[];
  @ApiProperty({ type: ForecastComparisonView }) compare!: ForecastComparisonView;
}

export class ForecastCompareTotalView {
  @ApiProperty({ description: 'Số dòng sau lọc (toàn bộ, không theo trang)' }) rowCount!: number;
  @ApiProperty({ type: [Number] }) cells!: (number | null)[];
  @ApiProperty({ type: ForecastComparisonView }) compare!: ForecastComparisonView;
}

export class ForecastChangesView {
  @ApiProperty({ type: [ForecastVersionView], description: 'Mọi lần nạp trong phạm vi, mới nhất trước' }) versions!: ForecastVersionView[];
  @ApiProperty({ type: [String], description: 'Các lần nạp đang hiển thị, mới nhất trước' }) selected!: string[];
  @ApiProperty({ type: ForecastCompareView, nullable: true, description: 'Cặp đang so; null khi chưa đủ 2 lần nạp' }) compare!: ForecastCompareView | null;
  @ApiProperty({ type: ForecastCompareTotalView, description: 'Hàng "Tổng đang lọc" (toàn bộ dòng sau lọc)' }) total!: ForecastCompareTotalView;
  @ApiProperty({ type: [ForecastCompareRowView], description: 'Dòng của trang hiện tại (đã sắp xếp)' }) rows!: ForecastCompareRowView[];
}
