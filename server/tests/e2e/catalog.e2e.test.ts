// E2E API F02a danh mục chỉ xem (plan TASK-B03) qua HTTP thật: Controller, DTO, Guard toàn cục, Service, JWT,
// Exception Filter THẬT; repository danh mục, nhà máy là bản giả dùng chung kho người dùng với Guard.
// Không cần CSDL; SP kiểm riêng ở tests/db/catalog.db.test.ts. Dữ liệu ảo (BR-30).
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AppModule } from '../../src/app.module.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../src/modules/auth/ports.js';
import { FakeRefreshTokenRepository } from '../support/authFakes.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import {
  AUTH_USER_REPOSITORY,
  LOGIN_ATTEMPT_STORE,
  PASSWORD_HASHER,
  TOKEN_REVOCATION_STORE,
  TOKEN_SERVICE,
} from '../../src/modules/auth/ports.js';
import { MASTER_DATA_CONTROLLERS, MASTER_DATA_SERVICES } from '../../src/modules/master-data/master-data.module.js';
import { CATALOG_REPOSITORY, CATALOG_WRITE_REPOSITORY, CONFIG_REPOSITORY, FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { LoadPositionRowsService } from '../../src/modules/position/services/load-position-rows.service.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeCatalogRepository, fakeMaterials, fakePairs, fakeSuppliers } from '../support/catalogFakes.js';
import { FakeCatalogWriteRepository, FakeConfigRepository } from '../support/configFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
const PASSWORD = 'catalog-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, noCatalog: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'thu.admin',
  planner: 'thu.planner',
  factory: 'thu.factory',
  viewer: 'thu.viewer',
  noCatalog: 'thu.khongdanhmuc',
};

let app: INestApplication;
let catalog: FakeCatalogRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [2, 5]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò tự tạo KHÔNG có catalog.view (A5: API tra cứu vẫn mở).
  const base = fakeUser(ID.noCatalog, USERNAME.noCatalog, 'VIEWER', hash);
  auth.users.set(ID.noCatalog, { ...base, user: { ...base.user, role: 'NO_CATALOG', roleName: 'Không có danh mục', permissions: ['dashboard.view'] } });

  const assigned = (id: number) => auth.users.get(id)?.user.factoryIds ?? [];
  catalog = new FakeCatalogRepository(fakeMaterials(), fakeSuppliers(), fakePairs(5), assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...MASTER_DATA_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(5), assigned) },
      { provide: CATALOG_REPOSITORY, useValue: catalog },
      // F02b có test riêng (config.e2e.test.ts); ở đây chỉ để module dựng được.
      { provide: CATALOG_WRITE_REPOSITORY, useValue: new FakeCatalogWriteRepository([]) },
      { provide: CONFIG_REPOSITORY, useValue: new FakeConfigRepository() },
      { provide: LoadPositionRowsService, useValue: { execute: async () => null } },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...MASTER_DATA_SERVICES,
    ],
  })
  class CatalogTestModule {}

  app = configureApp(await NestFactory.create(CatalogTestModule, { logger: false, abortOnError: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

const LIST_URLS = ['/api/v1/factories', '/api/v1/materials', '/api/v1/materials/categories', '/api/v1/suppliers', '/api/v1/factory-materials'];

describe('A5: API tra cứu mở cho mọi người đã đăng nhập', () => {
  it.each(LIST_URLS)('AC-02a.A1: không token → 401: %s', async (url) => {
    await http().get(url).expect(401);
  });

  it.each(LIST_URLS)('AC-02a.A2: vai trò không có catalog.view vẫn gọi được → 200: %s', async (url) => {
    const res = await http().get(url).set(bearer(tok.noCatalog)).expect(200);
    expect(res.body.success).toBe(true);
  });
});

describe('GET /materials', () => {
  it('AC-02a.M1: 200 kèm meta; đủ trường chỉ xem; lọc Category + Nhóm, tìm', async () => {
    const res = await http().get('/api/v1/materials?pageSize=10').set(bearer(tok.viewer)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: 6, totalPages: 1 });
    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      ['bagKg', 'category', 'displayDecimals', 'isActive', 'itemType', 'materialCode', 'materialGroup', 'materialId', 'materialName', 'packingSpec', 'pic'].sort(),
    );
    const f = await http()
      .get(`/api/v1/materials?category=${encodeURIComponent('Khoáng vi lượng')}&materialGroup=Premix&search=k%E1%BA%BDm`)
      .set(bearer(tok.planner))
      .expect(200);
    expect(f.body.data.map((m: { materialCode: string }) => m.materialCode)).toEqual(['0201']);
  });

  it('sắp xếp giảm dần theo tên; lọc isActive=false', async () => {
    const res = await http().get('/api/v1/materials?sort=materialName&order=desc&pageSize=10&page=1').set(bearer(tok.viewer)).expect(200);
    expect(res.body.data[0].materialName).toBe('Vitamin thử E');
    expect(catalog.materialFilters.at(-1)).toMatchObject({ sort: 'materialName', order: 'desc', limit: 10 });
    const off = await http().get('/api/v1/materials?isActive=false').set(bearer(tok.viewer)).expect(200);
    expect(off.body.data.map((m: { materialCode: string }) => m.materialCode)).toEqual(['0302']);
  });

  it.each(['materialGroup=Khac', 'pageSize=15', 'sort=MaterialID', 'isActive=co', 'order=up'])('AC-02a.M2: tham số sai → 400: %s', async (q) => {
    const res = await http().get(`/api/v1/materials?${q}`).set(bearer(tok.viewer)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('AC-02a.M3: /materials/categories trả Category khác nhau đã sắp xếp (không bị bắt nhầm thành /materials/:id)', async () => {
    const res = await http().get('/api/v1/materials/categories').set(bearer(tok.factory)).expect(200);
    expect(res.body.data).toEqual(['Enzyme', 'Khoáng vi lượng', 'Vitamin']);
  });
});

describe('GET /suppliers', () => {
  it('AC-02a.S1: lọc loại, sắp xếp lead time, đủ trường; FACTORY thấy toàn bộ (E2)', async () => {
    const res = await http().get('/api/v1/suppliers?supplierType=IMPORT&sort=leadTimeDays').set(bearer(tok.factory)).expect(200);
    expect(res.body.data.map((s: { supplierCode: string }) => s.supplierCode)).toEqual(['V004', 'V003']);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(
      ['country', 'isActive', 'leadTimeDays', 'shortName', 'supplierCode', 'supplierId', 'supplierName', 'supplierType', 'vendorGroup'].sort(),
    );
    const all = await http().get('/api/v1/suppliers?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 4, totalPages: 1 });
  });

  it.each(['supplierType=FOREIGN', 'sort=Country'])('tham số sai → 400: %s', async (q) => {
    await http().get(`/api/v1/suppliers?${q}`).set(bearer(tok.viewer)).expect(400);
  });
});

describe('GET /factory-materials (phạm vi nhà máy)', () => {
  it('AC-02a.P1: FACTORY gán NM 2, 5 → chỉ cặp của NM 2, 5', async () => {
    const res = await http().get('/api/v1/factory-materials?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect([...new Set(res.body.data.map((p: { factoryId: number }) => p.factoryId))]).toEqual([2, 5]);
    expect(res.body.meta.totalItems).toBe(6);
  });

  it('AC-02a.P2: FACTORY truyền factoryId=3 → 403; factoryId=5 → 200', async () => {
    const res = await http().get('/api/v1/factory-materials?factoryId=3').set(bearer(tok.factory)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    await http().get('/api/v1/factory-materials?factoryId=5').set(bearer(tok.factory)).expect(200);
  });

  it('AC-02a.P3: ADMIN lọc factoryId + isTracked=false; tìm mã NL; sắp xếp tên NL', async () => {
    const off = await http().get('/api/v1/factory-materials?factoryId=1&isTracked=false').set(bearer(tok.admin)).expect(200);
    expect(off.body.data.map((p: { materialCode: string }) => p.materialCode)).toEqual(['0201']);
    const s = await http().get('/api/v1/factory-materials?search=0102&sort=materialName&pageSize=10').set(bearer(tok.viewer)).expect(200);
    expect(s.body.meta.totalItems).toBe(5);
    expect(catalog.pairFilters.at(-1)).toMatchObject({ search: '0102', sort: 'materialName', onlyUserId: null });
  });

  it.each(['factoryId=0', 'factoryId=abc', 'isTracked=1', 'sort=IsActive', 'materialGroup=premix'])('tham số sai → 400: %s', async (q) => {
    await http().get(`/api/v1/factory-materials?${q}`).set(bearer(tok.admin)).expect(400);
  });
});

describe('GET /factories (mở rộng ở bước 3)', () => {
  it('AC-02a.F1: sắp xếp theo cột mới warehouseCode, plantType, isActive được nhận', async () => {
    for (const sort of ['warehouseCode', 'plantType', 'isActive']) await http().get(`/api/v1/factories?sort=${sort}`).set(bearer(tok.viewer)).expect(200);
    const own = await http().get('/api/v1/factories?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect(own.body.data.map((f: { factoryId: number }) => f.factoryId)).toEqual([2, 5]);
  });
});

describe('AppModule thật (không có CSDL): route và Swagger của bước 3', () => {
  let real: INestApplication;
  beforeAll(async () => {
    real = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await real.init();
  });
  afterAll(async () => {
    await real?.close();
  });

  it('các route mới đã gắn Guard: không token → 401', async () => {
    for (const url of LIST_URLS) await request(real.getHttpServer()).get(url).expect(401);
  });

  it('AC-02.01: Swagger chỉ có GET trên danh sách; route sửa duy nhất của NL, NCC, cặp là PIC / số lẻ, lead time, theo dõi (F02b)', async () => {
    const spec = apiSpec(real) as {
      paths: Record<string, Record<string, { security?: unknown[]; requestBody?: { content: { 'application/json': { schema: { $ref: string } } } } }>>;
      components: { schemas: Record<string, { properties: Record<string, unknown> }> };
    };
    const catalogPaths = Object.keys(spec.paths).filter((p) => /^\/api\/v1\/(materials|suppliers|factory-materials)/.test(p));
    expect(catalogPaths.sort()).toEqual([
      '/api/v1/factory-materials',
      '/api/v1/factory-materials/{factoryId}/{materialId}/tracking',
      '/api/v1/materials',
      '/api/v1/materials/categories',
      '/api/v1/materials/{id}',
      '/api/v1/suppliers',
      '/api/v1/suppliers/{id}',
      '/api/v1/suppliers/{id}/short-name',
    ]);
    const methods = (p: string) => Object.keys(spec.paths[p]);
    for (const p of ['/api/v1/factory-materials', '/api/v1/materials', '/api/v1/materials/categories', '/api/v1/suppliers']) expect(methods(p)).toEqual(['get']);
    for (const p of ['/api/v1/materials/{id}', '/api/v1/suppliers/{id}', '/api/v1/factory-materials/{factoryId}/{materialId}/tracking']) expect(methods(p)).toEqual(['put']);
    expect(methods('/api/v1/suppliers/{id}/short-name')).toEqual(['patch']);
    for (const p of catalogPaths) for (const m of methods(p)) expect(spec.paths[p][m].security).toEqual([{ bearer: [] }]);
    // Thân yêu cầu chỉ có đúng trường web được sửa: không có mã, tên, Category, Nhóm.
    const props = (path: string) => {
      const ref = spec.paths[path].put.requestBody!.content['application/json'].schema.$ref.split('/').pop()!;
      return Object.keys(spec.components.schemas[ref].properties).sort();
    };
    expect(props('/api/v1/materials/{id}')).toEqual(['displayDecimals', 'pic']);
    expect(props('/api/v1/suppliers/{id}')).toEqual(['leadTimeDays']);
    const shortRef = spec.paths['/api/v1/suppliers/{id}/short-name'].patch.requestBody!.content['application/json'].schema.$ref.split('/').pop()!;
    expect(Object.keys(spec.components.schemas[shortRef].properties)).toEqual(['shortName']);
    expect(props('/api/v1/factory-materials/{factoryId}/{materialId}/tracking')).toEqual(['confirmDeactivate', 'isTracked']);
  });
});
