// Nơi DUY NHẤT đọc giờ hệ thống để lấy "hôm nay" (G9, DEC-19). Service lấy ngày từ đây rồi truyền vào domain/ và SP.
import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { APP_CONFIG, type AppConfig } from '../../config/configuration.js';
import { todayIn } from './today.js';

@Injectable()
export class AppClock {
  readonly timeZone: string;

  constructor(@Inject(ConfigService) config: ConfigService) {
    this.timeZone = config.getOrThrow<AppConfig>(APP_CONFIG).timeZone;
  }

  /** Thời điểm hiện tại (UTC bên trong Date). */
  now(): Date {
    return new Date();
  }

  /** "Hôm nay" theo APP_TIMEZONE, dạng YYYY-MM-DD. */
  today(): string {
    return todayIn(this.timeZone, this.now());
  }
}
