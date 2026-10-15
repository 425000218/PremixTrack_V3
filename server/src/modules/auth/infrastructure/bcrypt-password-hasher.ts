// Băm mật khẩu bằng bcrypt, 12 vòng (BR-29; FE BcryptPasswordHasher). So bằng bcrypt.compare, không so chuỗi.
import { Injectable } from '@nestjs/common';
import bcrypt from 'bcryptjs';
import type { PasswordHasher } from '../ports.js';

export const BCRYPT_ROUNDS = 12;

@Injectable()
export class BcryptPasswordHasher implements PasswordHasher {
  hash(password: string): Promise<string> {
    return bcrypt.hash(password, BCRYPT_ROUNDS);
  }

  verify(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }
}
