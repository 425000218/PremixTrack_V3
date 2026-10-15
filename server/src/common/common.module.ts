import { Global, Module } from '@nestjs/common';
import { AppClock } from './time/app-clock.js';

/** Dịch vụ dùng chung cho mọi module (đồng hồ theo APP_TIMEZONE; sau này: Guard, audit). */
@Global()
@Module({
  providers: [AppClock],
  exports: [AppClock],
})
export class CommonModule {}
