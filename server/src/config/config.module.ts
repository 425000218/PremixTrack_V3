// ConfigModule dùng chung cho ứng dụng (AppModule) và lệnh CLI (cli/cli.module.ts): đọc server/.env một chỗ.
import { ConfigModule } from '@nestjs/config';
import { APP_CONFIG, loadConfig } from './configuration.js';

export const AppConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  // server/.env khi chạy trong thư mục server/; biến môi trường thật (deploy) được ưu tiên hơn file.
  envFilePath: ['.env'],
  load: [() => ({ [APP_CONFIG]: loadConfig(process.env) })],
});
