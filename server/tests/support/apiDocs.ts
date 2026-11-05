// Spec Swagger cho test nội dung API. /api/docs* nay bắt buộc Basic Auth (AC-DOC-01.x) mà AppModule thật trong test không có CSDL
// để đăng nhập, nên các test chỉ cần NỘI DUNG spec lấy thẳng từ cùng hàm dựng spec của ứng dụng (buildApiDocument), qua JSON như HTTP.
import type { INestApplication } from '@nestjs/common';
import { buildApiDocument } from '../../src/app.setup.js';

export function apiSpec<T = Record<string, unknown>>(app: INestApplication): T {
  return JSON.parse(JSON.stringify(buildApiDocument(app))) as T;
}
