// DTO của /roles (F01c; GV-05 class-validator + ValidationPipe, GV-12 sinh Swagger).
// DTO chỉ kiểm dạng dữ liệu; mẫu mã (A2), độ dài, mã quyền theo danh mục (A1) do domain/roleRules.ts kiểm trong service.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNotEmpty, IsOptional, IsString, MaxLength, ValidateIf } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { FACTORY_SCOPES } from '../domain/AuthUser.js';
import { PERMISSIONS } from '../domain/permissions.js';
import { ROLE_SORT_COLUMNS } from '../ports.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
/** Số mã quyền tối đa trong một lần gửi (danh mục hiện có 29 mã; chặn body quá lớn). */
const MAX_PERMISSIONS = 100;

export class ListRolesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ROLE_SORT_COLUMNS, default: 'roleCode' })
  @IsOptional()
  @IsIn(ROLE_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${ROLE_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ enum: FACTORY_SCOPES, description: 'Lọc theo phạm vi nhà máy của vai trò' })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsIn(FACTORY_SCOPES as unknown as string[], { message: 'Phải là ALL hoặc ASSIGNED' })
  factoryScope?: 'ALL' | 'ASSIGNED';
}

class RoleFieldsDto {
  @ApiProperty({ example: 'Planner phụ', maxLength: 100 })
  @Transform(trim)
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(100)
  roleName: string;

  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 250 })
  @IsOptional()
  @Transform(trim)
  @ValidateIf((_o, v) => v !== null)
  @IsString()
  @MaxLength(250)
  description?: string | null;

  @ApiProperty({ enum: FACTORY_SCOPES, description: 'ALL = mọi nhà máy; ASSIGNED = chỉ nhà máy được gán' })
  @IsString()
  @MaxLength(10)
  factoryScope: string;

  @ApiProperty({ enum: PERMISSIONS, isArray: true, description: 'Mã quyền trong danh mục (GET /permissions); mã lạ → 400' })
  @IsArray({ message: 'Phải là danh sách mã quyền' })
  @ArrayMaxSize(MAX_PERMISSIONS)
  @IsString({ each: true })
  permissions: string[];
}

export class CreateRoleDto extends RoleFieldsDto {
  @ApiProperty({ example: 'PLANNER_PHU', description: '2–30 ký tự: chữ hoa không dấu, số, gạch dưới; bắt đầu bằng chữ. Không đổi sau khi tạo (A2)' })
  @IsString()
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(30)
  roleCode: string;
}

/** Mã vai trò nằm ở đường dẫn, không đổi được (A2). */
export class UpdateRoleDto extends RoleFieldsDto {}

export class PermissionInfoView {
  @ApiProperty({ enum: PERMISSIONS, example: 'position.view' }) code: string;
  @ApiProperty({ example: 'position' }) group: string;
  @ApiProperty() label: string;
  @ApiProperty({ description: 'Thuộc bộ quyền cố định của ADMIN (A4)' }) adminFixed: boolean;
}

export class PermissionGroupView {
  @ApiProperty({ example: 'position' }) group: string;
  @ApiProperty() label: string;
}

export class PermissionCatalogView {
  @ApiProperty({ type: [PermissionGroupView] }) groups: PermissionGroupView[];
  @ApiProperty({ type: [PermissionInfoView] }) permissions: PermissionInfoView[];
}
