// Use case: xem cấu hình chung cfg_System (A5: mọi người đã đăng nhập; màn hình Cấu hình chung chỉ hiện nút sửa cho system-config.edit).
// Chỉ đọc thô qua usp_Config_Get; các màn hình khác dùng ngay giá trị này (AC-ADM-05.4).
import { Inject, Injectable } from '@nestjs/common';
import { CONFIG_REPOSITORY, type ConfigRepository, type SystemConfigRecord } from '../ports.js';

@Injectable()
export class GetSystemConfigService {
  constructor(@Inject(CONFIG_REPOSITORY) private readonly config: ConfigRepository) {}

  execute(): Promise<SystemConfigRecord> {
    return this.config.getSystemConfig();
  }
}
