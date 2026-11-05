// Middleware mỏng chặn /api/docs*: lấy header Authorization + IP, hỏi AuthorizeApiDocsService, lỗi → gói lỗi chuẩn.
// Đăng ký trong app.setup.ts TRƯỚC SwaggerModule.setup. Không log header, không đưa mật khẩu vào phản hồi.
import type { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../../../common/errors.js';
import { mapException } from '../../../common/http/http-exception.filter.js';
import { isApiDocsPath } from '../domain/basicAuth.js';
import type { AuthorizeApiDocsService } from '../services/authorize-api-docs.service.js';

export const API_DOCS_REALM = 'PremixTrack API';

/** `resolve` lấy service lúc có request (module chưa dựng service thì từ chối, mặc định deny — G5). */
export function apiDocsBasicAuth(resolve: () => AuthorizeApiDocsService | null) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    if (!isApiDocsPath(req.path)) {
      next();
      return;
    }
    try {
      const service = resolve();
      if (!service) throw new Error('AuthorizeApiDocsService chưa được đăng ký');
      await service.execute({ authorization: req.headers.authorization, ipAddress: req.ip ?? req.socket.remoteAddress ?? 'unknown' });
      res.setHeader('Cache-Control', 'no-store'); // spec API không nên nằm trong cache chung
      next();
    } catch (err) {
      const mapped = mapException(err);
      if (err instanceof UnauthorizedError) res.setHeader('WWW-Authenticate', `Basic realm="${API_DOCS_REALM}", charset="UTF-8"`);
      for (const [name, value] of Object.entries(mapped.headers ?? {})) res.setHeader(name, value);
      res.status(mapped.status).json(mapped.body);
    }
  };
}
