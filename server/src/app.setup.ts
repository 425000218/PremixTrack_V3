// Cấu hình dùng chung cho main.ts và test e2e, để test chạy đúng ứng dụng thật.
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { accessLog } from './common/http/access-log.middleware.js';
import { HttpExceptionFilter } from './common/http/http-exception.filter.js';
import { ResponseEnvelopeInterceptor } from './common/http/response-envelope.interceptor.js';
import { createValidationPipe } from './common/http/validation.js';

export const API_PREFIX = 'api/v1';
export const API_DOCS_PATH = 'api/docs';

export function configureApp(app: INestApplication): INestApplication {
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
  return app;
}
