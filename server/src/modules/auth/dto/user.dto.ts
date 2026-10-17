// DTO của /users và /roles (F01b; GV-05 class-validator + ValidationPipe, GV-12 sinh Swagger).
// DTO chỉ kiểm dạng dữ liệu; quy tắc (mẫu username, ≥ 8 ký tự, phạm vi nhà máy, A7) service kiểm lại bằng domain/userRules.ts.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { FACTORY_SCOPES } from '../domain/AuthUser.js';
import { PERMISSIONS } from '../domain/permissions.js';
import { MIN_PASSWORD_LENGTH } from '../domain/userRules.js';
import { USER_SORT_COLUMNS } from '../ports.js';
import { MAX_PASSWORD_LENGTH } from './auth.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Query "true" / "false" → boolean; giá trị khác giữ nguyên để IsBoolean báo lỗi. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);
/** Số nhà máy gán tối đa trong một lần gửi (chặn body quá lớn; số nhà máy thật cỡ vài chục). */
const MAX_FACTORIES = 500;

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: USER_SORT_COLUMNS, default: 'username' })
  @IsOptional()
  @IsIn(USER_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${USER_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ description: 'Lọc theo mã vai trò', example: 'PLANNER' })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @IsNotEmpty()
  @MaxLength(30)
  role?: string;

  @ApiPropertyOptional({ type: Boolean, description: 'true = đang hoạt động, false = đã khóa' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Chỉ tài khoản được gán nhà máy này' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;
}

class FactoryIdsField {
  @ApiProperty({ type: [Number], example: [2, 5], description: 'Mã nhà máy (FactoryID)' })
  @IsArray({ message: 'Phải là danh sách mã nhà máy' })
  @ArrayMaxSize(MAX_FACTORIES)
  @IsInt({ each: true, message: 'Mã nhà máy phải là số nguyên dương' })
  @Min(1, { each: true, message: 'Mã nhà máy phải là số nguyên dương' })
  factoryIds: number[];
}

export class CreateUserDto {
  @ApiProperty({ example: 'nm.hoa', maxLength: 50 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(50)
  username: string;

  @ApiProperty({ example: 'Nguyễn Thị Hoa', maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(150)
  fullName: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @Transform(trim)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(200)
  email?: string | null;

  @ApiProperty({ example: 'FACTORY' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc chọn vai trò' })
  @MaxLength(30)
  role: string;

  @ApiPropertyOptional({ type: [Number], example: [2, 5], description: 'Bắt buộc ≥ 1 khi vai trò phạm vi ASSIGNED' })
  @IsOptional()
  @IsArray({ message: 'Phải là danh sách mã nhà máy' })
  @ArrayMaxSize(MAX_FACTORIES)
  @IsInt({ each: true, message: 'Mã nhà máy phải là số nguyên dương' })
  @Min(1, { each: true, message: 'Mã nhà máy phải là số nguyên dương' })
  factoryIds?: number[];

  @ApiProperty({ format: 'password', minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH, description: 'Mật khẩu tạm' })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH, { message: `Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự` })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `Tối đa ${MAX_PASSWORD_LENGTH} ký tự` })
  password: string;
}

export class UpdateUserDto {
  @ApiProperty({ maxLength: 150 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(150)
  fullName: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 200 })
  @IsOptional()
  @Transform(trim)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(200)
  email?: string | null;

  @ApiProperty({ example: 'PLANNER' })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc chọn vai trò' })
  @MaxLength(30)
  role: string;

  @ApiProperty({ description: 'false = khóa tài khoản' })
  @IsBoolean({ message: 'Phải là true hoặc false' })
  isActive: boolean;
}

export class SetUserFactoriesDto extends FactoryIdsField {}

export class ResetUserPasswordDto {
  @ApiProperty({ format: 'password', minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH })
  @IsString()
  @MinLength(MIN_PASSWORD_LENGTH, { message: `Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự` })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `Tối đa ${MAX_PASSWORD_LENGTH} ký tự` })
  newPassword: string;
}

// ----- Mô tả phản hồi (chỉ dùng cho Swagger) -----

export class UserAccountView {
  @ApiProperty() userId: number;
  @ApiProperty() username: string;
  @ApiProperty() fullName: string;
  @ApiProperty({ type: String, nullable: true }) email: string | null;
  @ApiProperty({ example: 'FACTORY' }) role: string;
  @ApiProperty() roleName: string;
  @ApiProperty({ enum: FACTORY_SCOPES }) factoryScope: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty({ type: [Number] }) factoryIds: number[];
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiProperty({ format: 'date-time' }) updatedAt: string;
}

export class RoleSummaryView {
  @ApiProperty({ example: 'PLANNER' }) roleCode: string;
  @ApiProperty() roleName: string;
  @ApiProperty({ type: String, nullable: true }) description: string | null;
  @ApiProperty({ enum: FACTORY_SCOPES }) factoryScope: string;
  @ApiProperty() isSystem: boolean;
  @ApiProperty({ enum: PERMISSIONS, isArray: true }) permissions: string[];
  @ApiProperty() userCount: number;
}
