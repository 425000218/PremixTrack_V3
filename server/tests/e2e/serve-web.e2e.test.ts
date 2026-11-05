// US-ALL-08: server NestJS phục vụ giao diện đã build khi có WEB_DIST_DIR (docs/operations/deploy.md, D1 = A).
// Test tự dựng một thư mục dist giả trong thư mục tạm, không phụ thuộc client/dist thật.
import 'reflect-metadata';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
import { cacheControlFor, isApiPath } from '../../src/web/serve-web.js';

const INDEX_HTML = '<!doctype html><html><head><title>PremixTrack</title></head><body><div id="root"></div></body></html>';
const SECRET = 'BI-MAT-NGOAI-DIST';
const HIDDEN = 'FILE-AN-TRONG-DIST';

let sandbox: string;
let distDir: string;

function buildFakeDist(): void {
  sandbox = mkdtempSync(path.join(tmpdir(), 'premixtrack-web-'));
  distDir = path.join(sandbox, 'dist');
  for (const sub of ['assets', 'fonts', 'brand']) mkdirSync(path.join(distDir, sub), { recursive: true });
  writeFileSync(path.join(distDir, 'index.html'), INDEX_HTML);
  writeFileSync(path.join(distDir, 'theme-init.js'), '/* theme */');
  writeFileSync(path.join(distDir, 'assets', 'index-a1b2c3.js'), 'console.log(1);');
  writeFileSync(path.join(distDir, 'fonts', 'roboto-latin-400-normal.woff2'), Buffer.from([0x77, 0x4f, 0x46, 0x32]));
  writeFileSync(path.join(distDir, 'brand', 'logo.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  writeFileSync(path.join(distDir, '.hidden'), HIDDEN);
  writeFileSync(path.join(sandbox, 'secret.txt'), SECRET); // nằm NGOÀI dist, để kiểm path traversal
}

async function createApp(webDistDir: string | undefined): Promise<INestApplication> {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']) delete process.env[k];
  process.env.APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
  if (webDistDir === undefined) delete process.env.WEB_DIST_DIR;
  else process.env.WEB_DIST_DIR = webDistDir;
  const app = configureApp(await NestFactory.create(AppModule, { logger: false }));
  await app.init();
  return app;
}

/** Gửi đường dẫn NGUYÊN VĂN (supertest/URL có thể tự gọt `../` trước khi gửi, làm test traversal vô nghĩa). */
function rawGet(app: INestApplication, rawPath: string): Promise<{ status: number; body: string }> {
  const { port } = app.getHttpServer().address() as AddressInfo;
  return new Promise((resolve, reject) => {
    http
      .get({ host: '127.0.0.1', port, path: rawPath }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
      })
      .on('error', reject);
  });
}

beforeAll(() => buildFakeDist());
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

describe('có WEB_DIST_DIR', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp(distDir);
    await app.listen(0, '127.0.0.1');
  });
  afterAll(async () => {
    await app?.close();
  });

  it('AC-ALL-08.1: GET / → 200 HTML có <div id="root", không cache', async () => {
    const res = await request(app.getHttpServer()).get('/').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.text).toContain('<div id="root"');
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('AC-ALL-08.2: đường dẫn của giao diện (không đuôi file) → index.html, kể cả HEAD', async () => {
    for (const p of ['/position', '/users', '/position/12/34', '/login']) {
      const res = await request(app.getHttpServer()).get(p).expect(200);
      expect(res.text).toContain('<div id="root"');
    }
    const head = await request(app.getHttpServer()).head('/position').expect(200);
    expect(head.headers['content-type']).toMatch(/text\/html/);
  });

  it('AC-ALL-08.3: API và Swagger giữ nguyên; /api/v1/khong-co vẫn 404 JSON theo gói lỗi', async () => {
    const health = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(health.headers['content-type']).toMatch(/application\/json/);
    expect(health.body).toMatchObject({ success: true, data: { database: { status: 'NOT_RUN' } } });

    const docs = await request(app.getHttpServer()).get('/api/docs').expect(401); // Swagger bắt buộc Basic Auth (AC-DOC-01.1), không bị SPA fallback nuốt
    expect(docs.headers['content-type']).toMatch(/application\/json/);

    const missing = await request(app.getHttpServer()).get('/api/v1/khong-co').expect(404);
    expect(missing.headers['content-type']).toMatch(/application\/json/);
    expect(missing.body).toEqual({ success: false, error: { code: 'NOT_FOUND', message: expect.any(String), details: [] } });
    // /api và /api/gi-do (ngoài tiền tố /api/v1) cũng không bao giờ rơi vào index.html; vẫn là 404 mặc định của Express như trước
    for (const p of ['/api', '/api/khong-co']) {
      const res = await request(app.getHttpServer()).get(p).expect(404);
      expect(res.text).not.toContain('<div id="root"');
    }
  });

  it('AC-ALL-08.4: file thật trả đúng Content-Type và chính sách cache', async () => {
    const font = await request(app.getHttpServer()).get('/fonts/roboto-latin-400-normal.woff2').expect(200);
    expect(font.headers['content-type']).toMatch(/font\/woff2/);
    expect(font.headers['cache-control']).toBe('public, max-age=86400');

    const logo = await request(app.getHttpServer()).get('/brand/logo.png').expect(200);
    expect(logo.headers['content-type']).toMatch(/image\/png/);
    expect(logo.headers['cache-control']).toBe('public, max-age=86400');

    const asset = await request(app.getHttpServer()).get('/assets/index-a1b2c3.js').expect(200);
    expect(asset.headers['content-type']).toMatch(/javascript/);
    expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable');

    const theme = await request(app.getHttpServer()).get('/theme-init.js').expect(200);
    expect(theme.headers['content-type']).toMatch(/javascript/);
    expect(theme.headers['cache-control']).toBe('no-cache');
  });

  it('AC-ALL-08.4: hàm chọn cache theo vị trí file', () => {
    expect(cacheControlFor('assets/index-a1b2c3.css')).toContain('immutable');
    expect(cacheControlFor('index.html')).toBe('no-cache');
    expect(cacheControlFor('theme-init.js')).toBe('no-cache');
    expect(cacheControlFor('fonts/a.woff2')).toBe('public, max-age=86400');
    expect(cacheControlFor('brand/a.png')).toBe('public, max-age=86400');
    expect(cacheControlFor('favicon.ico')).toBe('no-cache');
    expect(isApiPath('/api')).toBe(true);
    expect(isApiPath('/api/v1/health')).toBe(true);
    expect(isApiPath('/apple')).toBe(false); // chỉ đúng /api hoặc /api/…, không phải mọi đường dẫn bắt đầu bằng chữ "api"
    expect(isApiPath('/position')).toBe(false);
  });

  it('AC-ALL-08.6: đường dẫn có đuôi file nhưng không có file → 404, không trả index.html', async () => {
    for (const p of ['/assets/cu-0000.js', '/favicon.ico', '/fonts/khong-co.woff2']) {
      const res = await request(app.getHttpServer()).get(p).expect(404);
      expect(res.text).not.toContain('<div id="root"');
    }
  });

  it('AC-ALL-08.7: path traversal không đọc được file ngoài thư mục giao diện; file ẩn không phục vụ', async () => {
    const attempts = [
      '/../secret.txt',
      '/fonts/../../secret.txt',
      '/%2e%2e/secret.txt',
      '/fonts/..%2f..%2fsecret.txt',
      '/%2e%2e%2fsecret.txt',
      '/fonts/%2e%2e/%2e%2e/secret.txt',
      '/..%5csecret.txt',
    ];
    for (const p of attempts) {
      const res = await rawGet(app, p);
      expect(res.status, p).not.toBe(200);
      expect(res.body, p).not.toContain(SECRET);
    }
    const hidden = await rawGet(app, '/.hidden');
    expect(hidden.body).not.toContain(HIDDEN);
  });

  it('AC-ALL-08.7: security headers (helmet) phủ cả trang và file tĩnh', async () => {
    for (const p of ['/', '/fonts/roboto-latin-400-normal.woff2', '/assets/index-a1b2c3.js']) {
      const res = await request(app.getHttpServer()).get(p).expect(200);
      expect(res.headers['x-content-type-options'], p).toBe('nosniff');
      expect(res.headers['content-security-policy'], p).toBeDefined();
      expect(res.headers['x-powered-by'], p).toBeUndefined();
    }
  });

  it('AC-ALL-08.8: chỉ GET/HEAD được trả giao diện; POST/DELETE đến đường dẫn giao diện → 404', async () => {
    const post = await request(app.getHttpServer()).post('/position').send({}).expect(404);
    expect(post.text).not.toContain('<div id="root"');
    const del = await request(app.getHttpServer()).delete('/users').expect(404);
    expect(del.text).not.toContain('<div id="root"');
  });
});

describe('không có WEB_DIST_DIR (dev, test)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp(undefined);
  });
  afterAll(async () => {
    await app?.close();
  });

  it('AC-ALL-08.5: GET / và /position → 404 như trước khi có tính năng (404 mặc định của Express ngoài /api/v1)', async () => {
    for (const p of ['/', '/position']) {
      const res = await request(app.getHttpServer()).get(p).expect(404);
      expect(res.text).not.toContain('<div id="root"');
    }
    await request(app.getHttpServer()).get('/api/v1/health').expect(200);
  });
});

describe('WEB_DIST_DIR sai', () => {
  const cases: Array<[string, () => string]> = [
    ['thư mục không tồn tại', () => path.join(sandbox, 'khong-co')],
    ['thư mục không có index.html', () => path.join(sandbox, 'dist', 'assets')],
  ];
  it.each(cases)('AC-ALL-08.5: %s → bỏ qua, server vẫn khởi động, / là 404', async (_name, pick) => {
    const app = await createApp(pick());
    try {
      const res = await request(app.getHttpServer()).get('/').expect(404);
      expect(res.text).not.toContain('<div id="root"');
      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    } finally {
      await app.close();
    }
  });
});

describe('thư mục giao diện nằm dưới thư mục có dấu chấm', () => {
  it('AC-ALL-08.2: vẫn trả index.html (sendFile không coi phần đường dẫn cài đặt là file ẩn)', async () => {
    const dotted = path.join(sandbox, '.deploy', 'dist');
    mkdirSync(dotted, { recursive: true });
    writeFileSync(path.join(dotted, 'index.html'), INDEX_HTML);
    const app = await createApp(dotted);
    try {
      const res = await request(app.getHttpServer()).get('/position').expect(200);
      expect(res.text).toContain('<div id="root"');
    } finally {
      await app.close();
    }
  });
});

describe('NODE_ENV=production và WEB_DIST_DIR', () => {
  const saved = { NODE_ENV: process.env.NODE_ENV, JWT_SECRET: process.env.JWT_SECRET };
  const missing = () => path.join(sandbox, 'khong-co');

  beforeAll(() => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_SECRET = 'khoa-thu-nghiem-khong-phai-bi-mat-0123456789';
  });
  afterAll(() => {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });

  it('AC-ALL-08.9: production + WEB_DIST_DIR sai → từ chối khởi động, lỗi nêu đường dẫn', async () => {
    await expect(createApp(missing())).rejects.toThrow(/WEB_DIST_DIR.*khong-co.*Từ chối khởi động/);
    await expect(createApp(path.join(sandbox, 'dist', 'assets'))).rejects.toThrow(/Từ chối khởi động/);
  });

  it('AC-ALL-08.9: production + WEB_DIST_DIR đúng → chạy và phục vụ giao diện', async () => {
    const app = await createApp(distDir);
    try {
      const res = await request(app.getHttpServer()).get('/position').expect(200);
      expect(res.text).toContain('<div id="root"');
    } finally {
      await app.close();
    }
  });

  it('AC-ALL-08.9: production + không đặt WEB_DIST_DIR → không đổi, chạy chỉ-API', async () => {
    const app = await createApp(undefined);
    try {
      await request(app.getHttpServer()).get('/').expect(404);
      await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    } finally {
      await app.close();
    }
  });
});
