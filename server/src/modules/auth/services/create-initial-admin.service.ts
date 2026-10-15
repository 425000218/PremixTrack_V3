// Use case: tạo tài khoản ADMIN đầu tiên (CLI `npm run create-admin`; FE CreateInitialAdminService).
// Kiểm tên, họ tên, email, mật khẩu ≥ 8 ký tự bằng domain/userRules.ts; chỉ lưu hash (BR-29).
// "Chưa có ADMIN đang hoạt động" và "tên chưa dùng" kiểm trong usp_Auth_CreateInitialAdmin có khóa (THROW 50409),
// để hai lần chạy đồng thời không tạo hai ADMIN.
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import { checkPassword, checkProfile, checkUsername } from '../domain/userRules.js';
import { AUTH_USER_REPOSITORY, PASSWORD_HASHER, type AuthUserRepository, type PasswordHasher } from '../ports.js';

export interface CreateInitialAdminInput {
  username: string;
  fullName: string;
  email: string | null;
  password: string;
}

export interface CreateInitialAdminResult {
  userId: number;
  username: string;
}

@Injectable()
export class CreateInitialAdminService {
  constructor(
    @Inject(AUTH_USER_REPOSITORY) private readonly users: AuthUserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
  ) {}

  async execute(input: CreateInitialAdminInput): Promise<CreateInitialAdminResult> {
    const username = input.username.trim();
    const fullName = input.fullName.trim();
    const email = input.email?.trim() || null;
    const details = [...checkUsername(username), ...checkProfile(fullName, email), ...checkPassword(input.password)];
    if (details.length > 0) throw new ValidationError('Dữ liệu tạo ADMIN không hợp lệ', details);

    const passwordHash = await this.hasher.hash(input.password);
    const userId = await this.users.createInitialAdmin({ username, fullName, email, passwordHash });
    return { userId, username };
  }
}
