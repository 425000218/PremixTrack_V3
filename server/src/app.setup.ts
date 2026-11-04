// Cấu hình dùng chung cho main.ts và test e2e, để test chạy đúng ứng dụng thật.
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { accessLog } from './common/http/access-log.middleware.js';
import { HttpExceptionFilter } from './common/http/http-exception.filter.js';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor.js';
import { APP_CONFIG, type AppConfig } from './config/configuration.js';
import { createValidationPipe } from './common/http/validation.js';
import { serveWebApp } from './web/serve-web.js';

export const API_PREFIX = 'api/v1';
export const API_DOCS_PATH = 'api/docs';

export function configureApp(app: INestApplication): INestApplication {
  // RS-03: sau reverse proxy phải khai số lớp proxy thì req.ip (giới hạn đăng nhập, nhật ký) mới là IP thật; mặc định 0 = tắt.
  const config = app.get(ConfigService, { strict: false }).get<AppConfig>(APP_CONFIG);
  const hops = config?.trustProxyHops ?? 0;
  if (hops > 0) app.getHttpAdapter().getInstance().set('trust proxy', hops);
  app.use(helmet()); // security headers (SK §5, GV-11)
  app.use(accessLog); // log truy cập (GV-10)
  app.setGlobalPrefix(API_PREFIX); // GV-06
  app.useGlobalPipes(createValidationPipe()); // GV-05
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor()); // GV-07
  app.useGlobalFilters(new HttpExceptionFilter()); // GV-07, G7

  // Swagger sinh từ code (GV-12). Trang /api/docs chưa giới hạn quyền api-docs.view: trình duyệt mở thẳng trang không
  // gửi được Bearer (Q-005). Gọi thử API trên trang vẫn phải bấm Authorize và theo quyền của từng API.
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('PremixTrack API')
      .setDescription('API của PremixTrack bản 3. Phản hồi { success, message, data, meta }; lỗi { success: false, error }.')
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup(API_DOCS_PATH, app, document, { customSiteTitle: 'PremixTrack API' });

  // Giao diện (client/dist) do chính server phục vụ khi có WEB_DIST_DIR (deploy.md, D1 = A); không có thì không đổi gì.
  serveWebApp(app, config?.webDistDir ?? null, config?.nodeEnv === 'production');
  return app;
}
