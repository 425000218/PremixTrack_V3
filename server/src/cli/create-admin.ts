// Tạo tài khoản ADMIN đầu tiên (F01a). Chạy trong thư mục server/ sau khi build:
//   npm run create-admin -- --username <tên> --full-name "<họ tên>" [--email <email>]
// Hỏi mật khẩu khi chạy (không hiện chữ, nhập 2 lần). Mật khẩu không nằm trong tham số, file, log; chỉ hash vào CSDL (BR-29).
// Chỉ chạy được khi chưa có ADMIN đang hoạt động (usp_Auth_CreateInitialAdmin chặn bằng THROW 50409).
import 'reflect-metadata';
import { parseArgs } from 'node:util';
import { NestFactory } from '@nestjs/core';
import { AppError } from '../common/errors.js';
import { DatabaseNotReadyError } from '../database/database-connection.js';
import { MIN_PASSWORD_LENGTH } from '../modules/auth/domain/userRules.js';
import { CreateInitialAdminService } from '../modules/auth/services/create-initial-admin.service.js';
import { CliModule } from './cli.module.js';
import { promptHidden } from './prompt.js';

const USAGE = 'Cách dùng: npm run create-admin -- --username <tên> --full-name "<họ tên>" [--email <email>]';

/** In lỗi cho người dùng; lỗi không lường trước chỉ in thông báo ngắn, không in chi tiết kết nối. */
function printError(err: unknown): void {
  if (err instanceof AppError || err instanceof DatabaseNotReadyError) {
    console.error(`Lỗi: ${err.message}`);
    for (const d of err instanceof AppError ? err.details : []) console.error(`  - ${d.field ? `${d.field}: ` : ''}${d.message}`);
    return;
  }
  const sqlNumber = (err as { number?: unknown })?.number;
  // THROW 504xx của SP là thông báo viết cho người dùng.
  if (typeof sqlNumber === 'number' && sqlNumber >= 50400 && sqlNumber <= 50409) console.error(`Lỗi: ${(err as Error).message}`);
  else console.error(`Lỗi: ${err instanceof Error ? err.name : 'không xác định'} — kiểm server/.env và CSDL PremixTrack_V3`);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { username: { type: 'string' }, 'full-name': { type: 'string' }, email: { type: 'string' } },
  });
  if (!values.username || !values['full-name']) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  const password = await promptHidden(`Mật khẩu ADMIN (tối thiểu ${MIN_PASSWORD_LENGTH} ký tự): `);
  const again = await promptHidden('Nhập lại mật khẩu: ');
  if (password !== again) {
    console.error('Lỗi: hai lần nhập mật khẩu không khớp');
    process.exitCode = 1;
    return;
  }

  const app = await NestFactory.createApplicationContext(CliModule, { logger: ['error'] });
  try {
    const result = await app.get(CreateInitialAdminService).execute({
      username: values.username,
      fullName: values['full-name'],
      email: values.email ?? null,
      password,
    });
    console.log(`Đã tạo ADMIN "${result.username}" (UserID ${result.userId}).`);
  } catch (err) {
    printError(err);
    process.exitCode = 1;
  } finally {
    await app.close();
  }
}

await main();
