// Cấu hình dùng chung cho main.ts và test e2e, để test chạy đúng ứng dụng thật.
import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { accessLog } from './common/http/access-log.middleware.js';
import { HttpExceptionFilter } from './common/http/http-exception.filter.js';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor.js';
import { serverTiming } from './common/http/server-timing.js';
import { APP_CONFIG, type AppConfig } from './config/configuration.js';
import { createValidationPipe } from './common/http/validation.js';
import { apiDocsBasicAuth } from './modules/auth/guards/api-docs-basic-auth.middleware.js';
import { AuthorizeApiDocsService } from './modules/auth/services/authorize-api-docs.service.js';
import { serveWebApp } from './web/serve-web.js';

export const API_PREFIX = 'api/v1';
export const API_DOCS_PATH = 'api/docs';

/** Spec OpenAPI của ứng dụng (GV-12); tách ra để test nội dung spec không phải đi qua cổng Basic Auth. */
export function buildApiDocument(app: INestApplication) {
  return SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('PremixTrack API')
      .setDescription('API của PremixTrack bản 3. Phản hồi { success, message, data, meta }; lỗi { success: false, error }.')
      .setVersion('1.0')
      .addBearerAuth()
      .build(),
  );
}

export function configureApp(app: INestApplication): INestApplication {
  // RS-03: sau reverse proxy phải khai số lớp proxy thì req.ip (giới hạn đăng nhập, nhật ký) mới là IP thật; mặc định 0 = tắt.
  const config = app.get(ConfigService, { strict: false }).get<AppConfig>(APP_CONFIG);
  const hops = config?.trustProxyHops ?? 0;
  if (hops > 0) app.getHttpAdapter().getInstance().set('trust proxy', hops);
  app.use(serverTiming); // header Server-Timing: mốc SQL, tính domain, cache vị thế (chỉ tên mốc + ms)
  app.use(helmet()); // security headers (SK §5, GV-11)
  app.use(accessLog); // log truy cập (GV-10)
  app.setGlobalPrefix(API_PREFIX); // GV-06
  app.useGlobalPipes(createValidationPipe()); // GV-05
  app.useGlobalInterceptors(new ResponseEnvelopeInterceptor()); // GV-07
  app.useGlobalFilters(new HttpExceptionFilter()); // GV-07, G7

  // Swagger sinh từ code (GV-12). Trang /api/docs (và /api/docs-json) bắt buộc Basic Auth bằng tài khoản của ứng dụng + quyền
  // api-docs.view (Q-005, chủ dự án đổi quyết định 05/11/2026); áp dụng mọi môi trường. Middleware phải đứng TRƯỚC
  // SwaggerModule.setup. Gọi thử API trên trang vẫn phải bấm Authorize (Bearer) và theo quyền của từng API.
  app.use(
    apiDocsBasicAuth(() => {
      try {
        return app.get(AuthorizeApiDocsService, { strict: false });
      } catch {
        return null; // module không dựng service → từ chối (mặc định deny)
      }
    }),
  );
  SwaggerModule.setup(API_DOCS_PATH, app, buildApiDocument(app), { customSiteTitle: 'PremixTrack API' });

  // Giao diện (client/dist) do chính server phục vụ khi có WEB_DIST_DIR (deploy.md, D1 = A); không có thì không đổi gì.
  serveWebApp(app, config?.webDistDir ?? null, config?.nodeEnv === 'production');
  return app;
}
