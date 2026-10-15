// Module cho lệnh CLI: cấu hình, kết nối CSDL, nhật ký và phần hạ tầng của auth; không có controller, không có Guard.
import { Module } from '@nestjs/common';
import { CommonModule } from '../common/common.module.js';
import { AppConfigModule } from '../config/config.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { AUTH_INFRASTRUCTURE } from '../modules/auth/auth.module.js';
import { CreateInitialAdminService } from '../modules/auth/services/create-initial-admin.service.js';

@Module({
  imports: [AppConfigModule, CommonModule, DatabaseModule],
  providers: [...AUTH_INFRASTRUCTURE, CreateInitialAdminService],
})
export class CliModule {}
