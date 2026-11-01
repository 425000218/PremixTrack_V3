// DTO của /auth (GV-05: class-validator + ValidationPipe; GV-12: sinh Swagger).
// Kiểm ở đây là kiểm dạng dữ liệu; quy tắc mật khẩu mới ≥ 8 ký tự service kiểm lại bằng domain/userRules.ts.
import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { FACTORY_SCOPES } from '../domain/AuthUser.js';
import { PERMISSIONS } from '../domain/permissions.js';
import { MIN_PASSWORD_LENGTH } from '../domain/userRules.js';

/** Mật khẩu dài hơn mức này bị từ chối (bcrypt chỉ dùng 72 byte đầu; chặn chuỗi quá dài làm chậm server). */
export const MAX_PASSWORD_LENGTH = 128;

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class LoginDto {
  @ApiProperty({ example: 'admin', maxLength: 50 })
  @Transform(trim)
  @IsString({ message: 'Tên đăng nhập phải là chuỗi' })
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(50, { message: 'Tối đa 50 ký tự' })
  username: string;

  @ApiProperty({ format: 'password', maxLength: MAX_PASSWORD_LENGTH })
  @IsString({ message: 'Mật khẩu phải là chuỗi' })
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `Tối đa ${MAX_PASSWORD_LENGTH} ký tự` })
  password: string;
}

export class ChangePasswordDto {
  @ApiProperty({ format: 'password' })
  @IsString({ message: 'Mật khẩu hiện tại phải là chuỗi' })
  @IsNotEmpty({ message: 'Bắt buộc' })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `Tối đa ${MAX_PASSWORD_LENGTH} ký tự` })
  currentPassword: string;

  @ApiProperty({ format: 'password', minLength: MIN_PASSWORD_LENGTH, maxLength: MAX_PASSWORD_LENGTH })
  @IsString({ message: 'Mật khẩu mới phải là chuỗi' })
  @MinLength(MIN_PASSWORD_LENGTH, { message: `Tối thiểu ${MIN_PASSWORD_LENGTH} ký tự` })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: `Tối đa ${MAX_PASSWORD_LENGTH} ký tự` })
  newPassword: string;
}

// ----- Mô tả phản hồi (chỉ dùng cho Swagger) -----

export class SessionUserView {
  @ApiProperty() userId: number;
  @ApiProperty() username: string;
  @ApiProperty() fullName: string;
  @ApiProperty({ type: String, nullable: true }) email: string | null;
  @ApiProperty({ example: 'PLANNER' }) role: string;
  @ApiProperty() roleName: string;
  @ApiProperty({ enum: FACTORY_SCOPES }) factoryScope: string;
  @ApiProperty() isActive: boolean;
  @ApiProperty({ type: [Number] }) factoryIds: number[];
  @ApiProperty({ enum: PERMISSIONS, isArray: true }) permissions: string[];
}

export class MeView extends SessionUserView {
  @ApiProperty({ example: 'Asia/Ho_Chi_Minh', description: 'Múi giờ ứng dụng (APP_TIMEZONE)' }) timeZone: string;
}

export class TokenView {
  @ApiProperty() accessToken: string;
  @ApiProperty({ example: 'Bearer' }) tokenType: string;
  @ApiProperty({ example: 900, description: 'Thời hạn access token, giây (JWT_EXPIRES_IN, mặc định 15 phút). Refresh token không nằm trong body, chỉ ở cookie HttpOnly.' }) expiresIn: number;
}

export class LoginView extends TokenView {
  @ApiProperty({ type: MeView }) user: MeView;
}
