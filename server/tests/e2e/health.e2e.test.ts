// GET /api/v1/health trên ứng dụng thật (AppModule + configureApp), CSDL chưa cấu hình → database NOT_RUN.
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';

describe('API khung', () => {
  let app: INestApplication;

  beforeAll(async () => {
    for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME']) delete process.env[k];
    process.env.APP_TIMEZONE = 'Asia/Ho_Chi_Minh';
    app = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('GET /api/v1/health → 200, gói { success, message, data }, database NOT_RUN', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body).toMatchObject({
      success: true,
      message: expect.any(String),
      data: {
        status: 'DEGRADED',
        timeZone: 'Asia/Ho_Chi_Minh',
        today: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
        database: { status: 'NOT_RUN', name: 'PremixTrack_V3', reason: expect.any(String) },
      },
    });
    expect(res.body).not.toHaveProperty('meta');
  });

  it('có security headers (helmet)', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['content-security-policy']).toBeDefined();
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('route không có → 404 trong gói lỗi chuẩn', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/khong-ton-tai').expect(404);
    expect(res.body).toEqual({ success: false, error: { code: 'NOT_FOUND', message: expect.any(String), details: [] } });
  });

  it('không có tiền tố /api/v1 → 404', async () => {
    await request(app.getHttpServer()).get('/health').expect(404);
  });

  it('Swagger ở /api/docs, có route health', async () => {
    await request(app.getHttpServer()).get('/api/docs').expect(401); // cần Basic Auth (AC-DOC-01.1)
    const spec = { body: apiSpec(app) as { paths: Record<string, unknown> } };
    expect(Object.keys(spec.body.paths)).toContain('/api/v1/health');
  });
});
