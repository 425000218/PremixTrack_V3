// Phục vụ giao diện React đã build (client/dist) từ chính server NestJS (docs/operations/deploy.md, quyết định D1 = A).
// Thuộc tầng khởi tạo ứng dụng (cùng chỗ với helmet, Swagger trong app.setup.ts), không phải nghiệp vụ: không có Controller,
// Service hay SQL nào ở đây. Chỉ bật khi WEB_DIST_DIR có giá trị; không có thì server hành xử y như trước (dev, test).
import { existsSync, statSync } from 'node:fs';
import path from 'node:path';
import { Logger, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

const ONE_YEAR_SECONDS = 365 * 24 * 60 * 60;
const ONE_DAY_SECONDS = 24 * 60 * 60;

function isFile(p: string): boolean {
  return existsSync(p) && statSync(p).isFile();
}

function isDirectory(p: string): boolean {
  return existsSync(p) && statSync(p).isDirectory();
}

/** `/api` và mọi thứ dưới nó (API, Swagger) không thuộc giao diện. */
export function isApiPath(urlPath: string): boolean {
  return urlPath === '/api' || urlPath.startsWith('/api/');
}

/** Chính sách cache theo vị trí file trong thư mục build (đường dẫn tương đối, dấu `/`). */
export function cacheControlFor(relativePath: string): string {
  // Vite băm nội dung vào tên file trong assets/ → đổi nội dung là đổi tên, cache dài và immutable là an toàn.
  if (relativePath.startsWith('assets/')) return `public, max-age=${ONE_YEAR_SECONDS}, immutable`;
  // Tên cố định, nội dung đổi theo bản phát hành → phải hỏi lại server mỗi lần (ETag cho phép trả 304, vẫn nhẹ).
  if (relativePath === 'index.html' || relativePath === 'theme-init.js') return 'no-cache';
  // Font và logo tên cố định, hiếm đổi → cache vừa phải (1 ngày) để lần sau đổi file vẫn tới tay người dùng.
  if (relativePath.startsWith('fonts/') || relativePath.startsWith('brand/')) return `public, max-age=${ONE_DAY_SECONDS}`;
  return 'no-cache';
}

/**
 * Bật phục vụ giao diện. Trả true khi đã bật. Gọi trong configureApp, SAU helmet() và log truy cập (security headers phủ cả
 * file tĩnh), TRƯỚC khi Nest đăng ký route (route chỉ đăng ký lúc init) để file thật được trả trước, API vẫn đi qua như cũ.
 */
export function serveWebApp(app: INestApplication, webDistDir: string | null, isProduction = false): boolean {
  if (!webDistDir) return false;
  const logger = new Logger('ServeWeb');
  const root = path.resolve(webDistDir);
  const indexFile = path.join(root, 'index.html');
  if (!isDirectory(root) || !isFile(indexFile)) {
    const problem = `WEB_DIST_DIR không trỏ tới thư mục giao diện đã build (thiếu thư mục hoặc index.html): ${root}`;
    // Production mà đã khai WEB_DIST_DIR thì thiếu giao diện là lỗi triển khai: dừng hẳn để không có bản deploy "chạy" mà không có giao diện.
    if (isProduction) throw new Error(`${problem}. Từ chối khởi động khi NODE_ENV=production.`);
    logger.warn(`${problem}. Không phục vụ giao diện (chế độ chỉ-API).`);
    return false;
  }

  // useStaticAssets chỉ có trên NestExpressApplication; app luôn chạy trên Express (platform-express) nên ép kiểu gọn ở đây.
  // express.static tự từ chối đường dẫn thoát khỏi root (../, %2e%2e) và bỏ qua file ẩn (dotfiles).
  (app as NestExpressApplication).useStaticAssets(root, {
    index: false, // "/" do SPA fallback trả, để có cùng một chính sách cache cho index.html
    redirect: false,
    setHeaders: (res, filePath) => {
      const relative = path.relative(root, filePath).split(path.sep).join('/');
      res.setHeader('Cache-Control', cacheControlFor(relative));
    },
  });

  // SPA fallback: GET/HEAD không phải /api và không có đuôi file (vd /position, /users/3) → index.html để React Router lo.
  // Đường dẫn có đuôi (vd /assets/cu.js, /favicon.ico) mà không có file thì KHÔNG trả index.html (tránh trả HTML cho thẻ script),
  // để rơi xuống 404 JSON chuẩn của API.
  app.use((req: Request, res: Response, next: NextFunction) => {
    if ((req.method !== 'GET' && req.method !== 'HEAD') || isApiPath(req.path) || path.extname(req.path) !== '') {
      next();
      return;
    }
    res.setHeader('Cache-Control', cacheControlFor('index.html'));
    // Có `root` thì kiểm file ẩn chỉ tính phần tương đối; truyền đường dẫn tuyệt đối sẽ bị 404 nếu thư mục cài đặt nằm dưới thư mục có dấu chấm (vd .claude, .deploy).
    res.sendFile('index.html', { root }, (err) => {
      if (err) next(err);
    });
  });

  logger.log(`Phục vụ giao diện từ ${root}`);
  return true;
}
