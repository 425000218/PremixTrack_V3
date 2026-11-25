// E2E F02b (US-ADM-05, US-SUP-02, US-SUP-09) qua HTTP thật: Controller, DTO, Guard toàn cục (mã quyền), Service, domain, JWT,
// Exception Filter THẬT; repository ghi (SP) là bản giả trong bộ nhớ mô phỏng 50404 / 50409 và nhật ký BR-53, vị thế dùng
// FakePositionRepository + calculatePosition thật (cho cảnh báo BR-12c). Không cần CSDL; SP kiểm ở tests/db/config.db.test.ts.
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AppModule } from '../../src/app.module.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppClock } from '../../src/common/time/app-clock.js';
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
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeCatalogRepository, fakeMaterials, fakePairs, fakeSuppliers } from '../support/catalogFakes.js';
import { FakeCatalogWriteRepository, FakeConfigRepository, fakeSystemConfig, fakeThreshold } from '../support/configFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, FakePositionRepository, fixturePairs } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
const PASSWORD = 'config-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, plannerBd: 8 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'thu.admin',
  planner: 'thu.planner',
  factory: 'thu.factory',
  viewer: 'thu.viewer',
  plannerBd: 'thu.planner.bd',
};

// Cặp thử (id lấy từ fixture đáp án): HG/3302060 còn PO Pending 20.825 kg; BD/3400701 không PO, Forecast tháng 633 kg;
// BD/3800208 không có Forecast.
const PAIRS = fixturePairs();
const pairOf = (factoryCode: string, materialCode: string) => PAIRS.find((p) => p.factoryCode === factoryCode && p.materialCode === materialCode)!;
const HG_PO = pairOf('HG', '3302060');
const BD_FC = pairOf('BD', '3400701');
const BD_NO_FC = pairOf('BD', '3800208');
const HG_ID = FAKE_FACTORY_IDS.HG;
const BD_ID = FAKE_FACTORY_IDS.BD;

let app: INestApplication;
let write: FakeCatalogWriteRepository;
let config: FakeConfigRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const thresholdUrl = (p: { factoryId: number; materialId: number }) => `/api/v1/config/thresholds/${p.factoryId}/${p.materialId}`;
const trackUrl = (p: { factoryId: number; materialId: number }) => `/api/v1/factory-materials/${p.factoryId}/${p.materialId}/tracking`;

function freshState() {
  write = new FakeCatalogWriteRepository(
    PAIRS.map((p) => ({
      factoryId: p.factoryId,
      factoryCode: p.factoryCode,
      materialId: p.materialId,
      materialCode: p.materialCode,
      isTracked: true,
      poPendingKg: p.purchaseOrders.reduce((t, l) => t + l.remainingKg, 0),
    })),
  );
  write.materials.set(1, { code: '0101', pic: 'Cũ', displayDecimals: 0 });
  write.suppliers.set(1, { code: 'V001', leadTimeDays: 7 });
  write.suppliers.set(2, { code: 'V002', leadTimeDays: null, shortName: 'ABC' });
  const assigned = (id: number) => (id === ID.factory ? [BD_ID, HG_ID] : id === ID.plannerBd ? [BD_ID] : []);
  config = new FakeConfigRepository(
    [],
    new Map(PAIRS.map((p) => [`${p.factoryId}:${p.materialId}`, { factoryCode: p.factoryCode, materialCode: p.materialCode }])),
    assigned,
  );
  return { assigned };
}

// Module dựng một lần; repository ghi/cấu hình thay mới trước mỗi ca bằng cách đổi tham chiếu bên trong đối tượng giả dùng chung.
const holder = { write: undefined as unknown as FakeCatalogWriteRepository, config: undefined as unknown as FakeConfigRepository };
// Proxy chuyển mọi truy cập sang đối tượng hiện tại (kể cả gán thuộc tính), để thay trạng thái sạch giữa các ca mà không dựng lại app.
function forward<T extends object>(current: () => T): T {
  return new Proxy({} as T, {
    get: (_t, k) => {
      const target = current();
      const v = Reflect.get(target, k);
      return typeof v === 'function' ? v.bind(target) : v;
    },
    set: (_t, k, v) => Reflect.set(current(), k, v),
  });
}
const writeProxy = forward(() => holder.write);
const configProxy = forward(() => holder.config);

beforeEach(() => {
  freshState();
  holder.write = write;
  holder.config = config;
});

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [BD_ID, HG_ID]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // PLANNER nhưng phạm vi ASSIGNED (chỉ BD): để kiểm G5 trên API ghi.
  const base = fakeUser(ID.plannerBd, USERNAME.plannerBd, 'PLANNER', hash, [BD_ID]);
  auth.users.set(ID.plannerBd, { ...base, user: { ...base.user, factoryScope: 'ASSIGNED' } });

  const assigned = (id: number) => auth.users.get(id)?.user.factoryIds ?? [];
  freshState();
  holder.write = write;
  holder.config = config;

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...MASTER_DATA_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: CATALOG_REPOSITORY, useValue: new FakeCatalogRepository(fakeMaterials(), fakeSuppliers(), fakePairs(5), assigned) },
      { provide: CATALOG_WRITE_REPOSITORY, useValue: writeProxy },
      { provide: CONFIG_REPOSITORY, useValue: configProxy },
      { provide: POSITION_REPOSITORY, useValue: new FakePositionRepository(undefined, undefined, assigned) },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...MASTER_DATA_SERVICES,
      ...POSITION_SERVICES,
    ],
  })
  class ConfigTestModule {}

  app = configureApp(await NestFactory.create(ConfigTestModule, { logger: false, abortOnError: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

const FULL_CONFIG = () => {
  const { updatedByName: _u, updatedAt: _t, ...body } = fakeSystemConfig();
  return body;
};

describe('GET /config/system (A5: mọi người đã đăng nhập)', () => {
  it('AC-ADM-05.1: không token → 401', async () => {
    await http().get('/api/v1/config/system').expect(401);
  });

  it.each(['admin', 'planner', 'factory', 'viewer'] as const)('AC-ADM-05.1: %s đọc được 18 tham số kèm người sửa', async (who) => {
    const res = await http().get('/api/v1/config/system').set(bearer(tok[who])).expect(200);
    expect(Object.keys(res.body.data).sort()).toEqual([...Object.keys(FULL_CONFIG()), 'updatedAt', 'updatedByName'].sort());
    expect(res.body.data).toMatchObject({ criticalDays: 7, warningDays: 15, overstockDays: 75, overstockDaysLowUsage: 90, staleDataDays: 2 });
  });
});

describe('PUT /config/system', () => {
  it('AC-ADM-05.1: ADMIN lưu cấu hình hợp lệ → 200, ghi người sửa + thời điểm, nhật ký cũ/mới chỉ gồm tham số đổi', async () => {
    const res = await http()
      .put('/api/v1/config/system')
      .set(bearer(tok.admin))
      .send({ ...FULL_CONFIG(), warningDays: 20, overstockDays: 80, staleDataDays: 3 })
      .expect(200);
    expect(res.body.data).toMatchObject({ warningDays: 20, overstockDays: 80, staleDataDays: 3, updatedByName: USERNAME.admin });
    expect(res.body.data.updatedAt).toBeTruthy();
    expect(config.audit).toHaveLength(1);
    expect(JSON.parse(config.audit[0].detail!)).toEqual({
      old: { warningDays: 15, overstockDays: 75, staleDataDays: 2 },
      new: { warningDays: 20, overstockDays: 80, staleDataDays: 3 },
    });
    // Màn hình khác đọc lại thấy ngay giá trị mới.
    const again = await http().get('/api/v1/config/system').set(bearer(tok.viewer)).expect(200);
    expect(again.body.data).toMatchObject({ warningDays: 20, staleDataDays: 3 });
  });

  it('AC-ADM-05.4: đổi StaleDataDays, TransitAlertDays và 3 tham số BR-49 → BR-51 được lưu', async () => {
    const body = { ...FULL_CONFIG(), staleDataDays: 5, transitAlertDays: 10, unusedStockDays: 90, reorderCoverDays: 25.5, usageDeviationPct: 40 };
    const res = await http().put('/api/v1/config/system').set(bearer(tok.admin)).send(body).expect(200);
    expect(res.body.data).toMatchObject({ staleDataDays: 5, transitAlertDays: 10, unusedStockDays: 90, reorderCoverDays: 25.5, usageDeviationPct: 40 });
  });

  it('AC-SUP-13.11 (BR-64): sửa transferLeadDays 2 → 5 → 200, nhật ký cũ và mới; 0 và 30 hợp lệ; client cũ không gửi trường này → giữ nguyên', async () => {
    const res = await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), transferLeadDays: 5 }).expect(200);
    expect(res.body.data.transferLeadDays).toBe(5);
    expect(JSON.parse(config.audit[0].detail!)).toEqual({ old: { transferLeadDays: 2 }, new: { transferLeadDays: 5 } });
    for (const v of [0, 30]) {
      const ok = await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), transferLeadDays: v }).expect(200);
      expect(ok.body.data.transferLeadDays).toBe(v);
    }
    const { transferLeadDays: _omit, ...legacy } = FULL_CONFIG();
    const kept = await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...legacy, staleDataDays: 4 }).expect(200);
    expect(kept.body.data).toMatchObject({ transferLeadDays: 30, staleDataDays: 4 });
  });

  it.each([
    ['31', 31],
    ['-1', -1],
    ['2,5', 2.5],
    ['chữ', 'hai'],
  ])('AC-SUP-13.11 (BR-64): transferLeadDays %s → 400, không lưu, không ghi nhật ký', async (_name, value) => {
    const res = await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), transferLeadDays: value }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(config.config.transferLeadDays).toBe(2);
    expect(config.audit).toHaveLength(0);
  });

  it.each(['planner', 'factory', 'viewer'] as const)('AC-SUP-13.11: %s không có system-config.edit → 403', async (who) => {
    await http().put('/api/v1/config/system').set(bearer(tok[who])).send({ ...FULL_CONFIG(), transferLeadDays: 5 }).expect(403);
    expect(config.config.transferLeadDays).toBe(2);
  });

  it.each([
    ['Warning = Critical', { warningDays: 7 }, 'warningDays'],
    ['Warning < Critical', { warningDays: 3 }, 'warningDays'],
    ['Overstock ≤ Warning', { overstockDays: 15 }, 'overstockDays'],
    ['Overstock NL dùng ít < Overstock', { overstockDaysLowUsage: 70 }, 'overstockDaysLowUsage'],
    ['StaleDataDays = 0', { staleDataDays: 0 }, 'staleDataDays'],
  ])('AC-ADM-05.2: %s → 400, cấu hình không đổi', async (_name, change, field) => {
    const res = await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), ...change }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.map((d: { field: string }) => d.field)).toContain(field);
    expect(config.config.warningDays).toBe(15);
    expect(config.audit).toHaveLength(0);
  });

  it('AC-ADM-05.2: thiếu tham số hoặc thừa trường → 400', async () => {
    const { staleDataDays: _omit, ...missing } = FULL_CONFIG();
    await http().put('/api/v1/config/system').set(bearer(tok.admin)).send(missing).expect(400);
    await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), tenKhac: 1 }).expect(400);
    await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), warningDays: 'hai muoi' }).expect(400);
    expect(config.audit).toHaveLength(0);
  });

  it('AC-ADM-05.3: cấu hình mới làm ghi đè của hai cặp sai thứ tự → 409 kèm danh sách cặp, không lưu', async () => {
    config.thresholds.push(
      fakeThreshold({ thresholdId: 1, factoryId: BD_ID, factoryCode: 'BD', materialId: BD_FC.materialId, materialCode: BD_FC.materialCode, warningDays: 12 }), // ổn: 10 < 12
      fakeThreshold({ thresholdId: 2, factoryId: BD_ID, factoryCode: 'BD', materialId: BD_NO_FC.materialId, materialCode: BD_NO_FC.materialCode, warningDays: 9 }), // 9 ≤ Critical 10
      fakeThreshold({ thresholdId: 3, factoryId: HG_ID, factoryCode: 'HG', materialId: HG_PO.materialId, materialCode: HG_PO.materialCode, overstockDays: 19 }), // Warning mới 20 ≥ 19
    );
    const res = await http()
      .put('/api/v1/config/system')
      .set(bearer(tok.admin))
      .send({ ...FULL_CONFIG(), criticalDays: 10, warningDays: 20, overstockDays: 70 })
      .expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(res.body.error.details).toEqual([
      { field: 'BD/3800208', message: 'Warning 9 · Overstock —' },
      { field: 'HG/3302060', message: 'Warning — · Overstock 19' },
    ]);
    expect(res.body.error.message).toContain('2 cặp');
    expect(config.config.criticalDays).toBe(7);
    expect(config.audit).toHaveLength(0);
    // Sửa ghi đè rồi lưu lại → được.
    config.thresholds[1].warningDays = 15;
    config.thresholds[2].overstockDays = 60;
    await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), criticalDays: 10, warningDays: 20, overstockDays: 70 }).expect(200);
  });

  it('AC-ADM-05.3: kiểm BR-12b chạy TRONG khối giữ khóa (guard của repository), không đứng ngoài', async () => {
    await http().put('/api/v1/config/system').set(bearer(tok.admin)).send(FULL_CONFIG()).expect(200);
    expect(config.guardCalls).toBe(1);
  });

  it.each(['planner', 'factory', 'viewer'] as const)('AC-ADM-05.1: %s không có system-config.edit → 403, không đổi', async (who) => {
    const res = await http().put('/api/v1/config/system').set(bearer(tok[who])).send({ ...FULL_CONFIG(), warningDays: 20 }).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(config.config.warningDays).toBe(15);
  });

  it('AC-ADM-05.1: không token → 401', async () => {
    await http().put('/api/v1/config/system').send(FULL_CONFIG()).expect(401);
  });
});

describe('PUT /materials/:id (thuộc tính NL)', () => {
  it('AC-ADM-05.5: ADMIN sửa PIC và số lẻ → 200, nhật ký cũ/mới (BR-53)', async () => {
    const res = await http().put('/api/v1/materials/1').set(bearer(tok.admin)).send({ pic: '  Lan  ', displayDecimals: 2 }).expect(200);
    expect(res.body.data).toEqual({ materialId: 1, pic: 'Lan', displayDecimals: 2 });
    expect(write.audit).toHaveLength(1);
    expect(write.audit[0]).toMatchObject({ action: 'material.update', entityType: 'dim_Material', entityKey: '0101', username: USERNAME.admin });
    expect(JSON.parse(write.audit[0].detail!)).toEqual({ old: { pic: 'Cũ', displayDecimals: 0 }, new: { pic: 'Lan', displayDecimals: 2 } });
  });

  it('AC-ADM-05.5: PIC bỏ trống → xóa PIC (null)', async () => {
    const res = await http().put('/api/v1/materials/1').set(bearer(tok.admin)).send({ displayDecimals: 1 }).expect(200);
    expect(res.body.data.pic).toBeNull();
  });

  it.each([
    ['mã', { materialCode: 'X' }],
    ['tên', { materialName: 'Tên mới' }],
    ['Category', { category: 'Khác' }],
    ['Nhóm', { materialGroup: 'Premix' }],
  ])('AC-02.01: gửi thêm %s → 400, không gọi SP', async (_name, extra) => {
    const res = await http().put('/api/v1/materials/1').set(bearer(tok.admin)).send({ pic: 'A', displayDecimals: 1, ...extra }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(write.calls).toHaveLength(0);
  });

  it.each([{ displayDecimals: 4 }, { displayDecimals: -1 }, { displayDecimals: 1.5 }, { displayDecimals: '2' }, { pic: 'x'.repeat(101), displayDecimals: 1 }, {}])(
    'AC-ADM-05.5: dữ liệu sai %j → 400',
    async (body) => {
      await http().put('/api/v1/materials/1').set(bearer(tok.admin)).send(body).expect(400);
      expect(write.calls).toHaveLength(0);
    },
  );

  it('AC-ADM-05.5: không có NL → 404; id không phải số → 400', async () => {
    const res = await http().put('/api/v1/materials/999').set(bearer(tok.admin)).send({ displayDecimals: 1 }).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
    await http().put('/api/v1/materials/abc').set(bearer(tok.admin)).send({ displayDecimals: 1 }).expect(400);
  });

  it.each(['planner', 'factory', 'viewer'] as const)('AC-ADM-05.5: %s không có material.edit → 403', async (who) => {
    await http().put('/api/v1/materials/1').set(bearer(tok[who])).send({ displayDecimals: 1 }).expect(403);
    expect(write.calls).toHaveLength(0);
  });

  it('AC-ADM-05.5: không token → 401', async () => {
    await http().put('/api/v1/materials/1').send({ displayDecimals: 1 }).expect(401);
  });
});

describe('PUT /suppliers/:id (lead time NCC)', () => {
  it('AC-ADM-05.5: ADMIN sửa lead time → 200, nhật ký cũ/mới', async () => {
    const res = await http().put('/api/v1/suppliers/1').set(bearer(tok.admin)).send({ leadTimeDays: 30 }).expect(200);
    expect(res.body.data).toEqual({ supplierId: 1, leadTimeDays: 30 });
    expect(JSON.parse(write.audit[0].detail!)).toEqual({ old: { leadTimeDays: 7 }, new: { leadTimeDays: 30 } });
  });

  it('AC-ADM-05.5: lead time null = chưa có; biên 0 và 365 hợp lệ', async () => {
    for (const v of [null, 0, 365]) {
      const res = await http().put('/api/v1/suppliers/1').set(bearer(tok.admin)).send({ leadTimeDays: v }).expect(200);
      expect(res.body.data.leadTimeDays).toBe(v);
    }
  });

  it.each([{ leadTimeDays: -1 }, { leadTimeDays: 366 }, { leadTimeDays: 7.5 }, { leadTimeDays: '7' }, {}, { leadTimeDays: 7, supplierName: 'Tên khác' }])(
    'AC-ADM-05.5: dữ liệu sai %j → 400 (thiếu trường không xóa nhầm lead time)',
    async (body) => {
      await http().put('/api/v1/suppliers/1').set(bearer(tok.admin)).send(body).expect(400);
      expect(write.calls).toHaveLength(0);
    },
  );

  it('AC-ADM-05.5: không có NCC → 404; planner, factory, viewer không có supplier.edit → 403', async () => {
    await http().put('/api/v1/suppliers/999').set(bearer(tok.admin)).send({ leadTimeDays: 5 }).expect(404);
    for (const who of ['planner', 'factory', 'viewer'] as const) await http().put('/api/v1/suppliers/1').set(bearer(tok[who])).send({ leadTimeDays: 5 }).expect(403);
  });
});

describe('PATCH /suppliers/:id/short-name (tên viết tắt NCC, Q-130)', () => {
  it('AC-ADM-05.6: ADMIN sửa tên viết tắt → 200, cắt khoảng trắng, nhật ký cũ/mới theo BR-53', async () => {
    const res = await http().patch('/api/v1/suppliers/1/short-name').set(bearer(tok.admin)).send({ shortName: '  Hóa chất VN  ' }).expect(200);
    expect(res.body.data).toEqual({ supplierId: 1, shortName: 'Hóa chất VN' });
    expect(JSON.parse(write.audit[0].detail!)).toEqual({ old: { shortName: null }, new: { shortName: 'Hóa chất VN' } });
    expect(write.audit[0].action).toBe('supplier.update');
  });

  it('AC-ADM-05.6: chuỗi rỗng hoặc null = xóa tên viết tắt; đúng 30 ký tự hợp lệ', async () => {
    for (const [sent, saved] of [['', null], ['   ', null], [null, null], ['x'.repeat(30), 'x'.repeat(30)]] as const) {
      const res = await http().patch('/api/v1/suppliers/1/short-name').set(bearer(tok.admin)).send({ shortName: sent }).expect(200);
      expect(res.body.data.shortName).toBe(saved);
    }
  });

  it.each([{ shortName: 'x'.repeat(31) }, { shortName: 5 }, {}, { shortName: 'A', supplierName: 'Tên khác' }])(
    'AC-ADM-05.7: dữ liệu sai %j → 400, không gọi SP (thiếu trường không xóa nhầm)',
    async (body) => {
      await http().patch('/api/v1/suppliers/1/short-name').set(bearer(tok.admin)).send(body).expect(400);
      expect(write.calls).toHaveLength(0);
    },
  );

  it('AC-ADM-05.7: trùng tên viết tắt của NCC khác (không phân biệt hoa thường) → 409, không ghi nhật ký; tự giữ tên cũ của mình thì được', async () => {
    const res = await http().patch('/api/v1/suppliers/1/short-name').set(bearer(tok.admin)).send({ shortName: 'abc' }).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(write.audit).toHaveLength(0);
    await http().patch('/api/v1/suppliers/2/short-name').set(bearer(tok.admin)).send({ shortName: 'ABC' }).expect(200);
  });

  it('AC-ADM-05.7: không có NCC → 404; planner, factory, viewer không có supplier.edit → 403', async () => {
    await http().patch('/api/v1/suppliers/999/short-name').set(bearer(tok.admin)).send({ shortName: 'A' }).expect(404);
    for (const who of ['planner', 'factory', 'viewer'] as const) {
      await http().patch('/api/v1/suppliers/1/short-name').set(bearer(tok[who])).send({ shortName: 'A' }).expect(403);
    }
  });
});

describe('PUT /factory-materials/:factoryId/:materialId/tracking (BR-52)', () => {
  it('AC-SUP-02.1: PLANNER tắt cặp không còn PO Pending → 200, nhật ký cũ/mới, không cần xác nhận', async () => {
    const res = await http().put(trackUrl(BD_FC)).set(bearer(tok.planner)).send({ isTracked: false }).expect(200);
    expect(res.body.data).toEqual({ factoryId: BD_ID, materialId: BD_FC.materialId, isTracked: false });
    expect(JSON.parse(write.audit[0].detail!)).toEqual({ old: { isTracked: true }, new: { isTracked: false } });
    expect(write.pairs.find((p) => p.materialId === BD_FC.materialId)!.isTracked).toBe(false);
  });

  it('AC-SUP-02.1: bật lại cặp đã tắt → 200', async () => {
    await http().put(trackUrl(BD_FC)).set(bearer(tok.planner)).send({ isTracked: false }).expect(200);
    const res = await http().put(trackUrl(BD_FC)).set(bearer(tok.planner)).send({ isTracked: true }).expect(200);
    expect(res.body.data.isTracked).toBe(true);
  });

  it('AC-SUP-02.2: tắt cặp còn PO Pending 20.825 kg thiếu confirmDeactivate → 409, không ghi gì (kể cả nhật ký)', async () => {
    const res = await http().put(trackUrl(HG_PO)).set(bearer(tok.planner)).send({ isTracked: false }).expect(409);
    expect(res.body.error.code).toBe('CONFLICT');
    expect(res.body.error.message).toContain('còn đơn mua hàng đang chờ nhận');
    expect(res.body.error.message).toContain('confirmDeactivate');
    expect(write.pairs.find((p) => p.materialId === HG_PO.materialId)!.isTracked).toBe(true);
    expect(write.audit).toHaveLength(0);
  });

  it('AC-SUP-02.2: confirmDeactivate = false cũng bị 409 như thiếu', async () => {
    await http().put(trackUrl(HG_PO)).set(bearer(tok.planner)).send({ isTracked: false, confirmDeactivate: false }).expect(409);
    expect(write.audit).toHaveLength(0);
  });

  it('AC-SUP-02.2: gửi lại kèm confirmDeactivate = true → 200, nhật ký ghi cả việc xác nhận và số kg PO còn lại', async () => {
    const res = await http().put(trackUrl(HG_PO)).set(bearer(tok.planner)).send({ isTracked: false, confirmDeactivate: true }).expect(200);
    expect(res.body.data.isTracked).toBe(false);
    expect(JSON.parse(write.audit[0].detail!)).toEqual({ old: { isTracked: true }, new: { isTracked: false, confirmDeactivate: true, poPendingKg: 20825 } });
  });

  it('AC-SUP-02.2: confirmDeactivate không phải true/false → 400', async () => {
    await http().put(trackUrl(HG_PO)).set(bearer(tok.planner)).send({ isTracked: false, confirmDeactivate: 'yes' }).expect(400);
    await http().put(trackUrl(HG_PO)).set(bearer(tok.planner)).send({ confirmDeactivate: true }).expect(400);
    expect(write.calls).toHaveLength(0);
  });

  it('AC-SUP-02.2: bật theo dõi một cặp còn PO không cần xác nhận', async () => {
    write.pairs.find((p) => p.materialId === HG_PO.materialId)!.isTracked = false;
    await http().put(trackUrl(HG_PO)).set(bearer(tok.planner)).send({ isTracked: true }).expect(200);
  });

  it.each(['factory', 'viewer'] as const)('AC-SUP-02.3: %s không có factory-material.edit → 403, không ghi', async (who) => {
    const res = await http().put(trackUrl(BD_FC)).set(bearer(tok[who])).send({ isTracked: false }).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(write.calls).toHaveLength(0);
  });

  it('AC-SUP-02.3: không token → 401', async () => {
    await http().put(trackUrl(BD_FC)).send({ isTracked: false }).expect(401);
  });

  it('G5: PLANNER phạm vi ASSIGNED (chỉ BD) tắt cặp nhà máy HG → 403; cặp BD → 200', async () => {
    await http().put(trackUrl(HG_PO)).set(bearer(tok.plannerBd)).send({ isTracked: false, confirmDeactivate: true }).expect(403);
    expect(write.calls).toHaveLength(0);
    await http().put(trackUrl(BD_FC)).set(bearer(tok.plannerBd)).send({ isTracked: false }).expect(200);
  });

  it('AC-SUP-02.1: cặp không có trong danh mục → 404', async () => {
    await http().put(trackUrl({ factoryId: BD_ID, materialId: 9999 })).set(bearer(tok.planner)).send({ isTracked: false }).expect(404);
  });
});

describe('PUT /config/thresholds/:factoryId/:materialId', () => {
  it('AC-SUP-09.1: PLANNER ghi đè Overstock = 60 → 200, danh sách có dòng mới, nhật ký old = null', async () => {
    const res = await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ overstockDays: 60 }).expect(200);
    expect(res.body.data.values).toMatchObject({ warningDays: null, overstockDays: 60, safetyDays: null, deliveryDays: null, deliveryQtyKg: null, note: null });
    expect(res.body.data.warnings).toEqual([]);
    expect(JSON.parse(config.audit[0].detail!)).toMatchObject({ old: null, new: { overstockDays: 60 } });
    const list = await http().get('/api/v1/config/thresholds').set(bearer(tok.viewer)).expect(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0]).toMatchObject({ factoryCode: 'BD', materialCode: '3400701', overstockDays: 60 });
  });

  it('AC-SUP-09.1: ADMIN cũng ghi đè được (threshold.edit); ghi lần hai thay giá trị, nhật ký có old', async () => {
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.admin)).send({ overstockDays: 60 }).expect(200);
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.admin)).send({ warningDays: 20, overstockDays: 50, safetyDays: 3, note: ' đổi ' }).expect(200);
    expect(config.thresholds).toHaveLength(1);
    expect(JSON.parse(config.audit[1].detail!)).toMatchObject({ old: { overstockDays: 60, note: null }, new: { warningDays: 20, overstockDays: 50, safetyDays: 3, note: 'đổi' } });
  });

  it('AC-SUP-09.1: xóa ghi đè → 204; danh sách rỗng (về mặc định); xóa lần hai → 404', async () => {
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ overstockDays: 60 }).expect(200);
    await http().delete(thresholdUrl(BD_FC)).set(bearer(tok.planner)).expect(204);
    const list = await http().get('/api/v1/config/thresholds').set(bearer(tok.viewer)).expect(200);
    expect(list.body.data).toEqual([]);
    expect(JSON.parse(config.audit[1].detail!)).toMatchObject({ old: { overstockDays: 60 }, new: null });
    await http().delete(thresholdUrl(BD_FC)).set(bearer(tok.planner)).expect(404);
  });

  it.each([
    ['Warning = Critical chung (7)', { warningDays: 7 }],
    ['Warning 80 ≥ Overstock mặc định 75', { warningDays: 80 }],
    ['Overstock 10 ≤ Warning mặc định 15', { overstockDays: 10 }],
    ['Warning 30 = Overstock 30', { warningDays: 30, overstockDays: 30 }],
    ['SafetyDays 366', { safetyDays: 366 }],
    ['SafetyDays -1', { safetyDays: -1 }],
    ['DeliveryDays 0', { deliveryDays: 0 }],
    ['DeliveryDays 366', { deliveryDays: 366 }],
    ['DeliveryQtyKg 0', { deliveryQtyKg: 0 }],
    ['DeliveryQtyKg 1,5', { deliveryQtyKg: 1.5 }],
    ['không có giá trị nào', {}],
    ['toàn null', { warningDays: null, overstockDays: null }],
    ['Warning là chuỗi', { warningDays: 'hai' }],
    ['ghi chú 251 ký tự', { overstockDays: 60, note: 'x'.repeat(251) }],
    ['trường lạ', { overstockDays: 60, factoryId: 3 }],
  ])('AC-SUP-09.2: %s → 400, không ghi', async (_name, body) => {
    const res = await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send(body).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(config.thresholds).toEqual([]);
    expect(config.audit).toEqual([]);
  });

  it('AC-SUP-09.2: biên hợp lệ — SafetyDays 0, DeliveryDays 365, DeliveryQtyKg 1', async () => {
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ safetyDays: 0 }).expect(200);
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ deliveryDays: 365 }).expect(200);
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ deliveryQtyKg: 1 }).expect(200);
  });

  it('AC-SUP-09.2: thứ tự kiểm theo cấu hình HIỆN TẠI: sau khi ADMIN đổi Warning mặc định lên 40, ghi đè Overstock 30 bị từ chối', async () => {
    await http().put('/api/v1/config/system').set(bearer(tok.admin)).send({ ...FULL_CONFIG(), warningDays: 40 }).expect(200);
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ overstockDays: 30 }).expect(400);
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ overstockDays: 60 }).expect(200);
  });

  it('AC-SUP-09.3: DeliveryQtyKg 1.000 > nhu cầu tháng 633 kg (Forecast) → 200 VẪN LƯU, kèm cảnh báo mềm có số tấn/tháng và nguồn', async () => {
    const res = await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ deliveryQtyKg: 1000 }).expect(200);
    expect(res.body.data.warnings).toHaveLength(1);
    expect(res.body.data.warnings[0]).toMatchObject({ code: 'DELIVERY_QTY_OVER_MONTHLY_DEMAND', deliveryQtyKg: 1000, monthlyDemandKg: 633, source: 'FORECAST' });
    expect(res.body.data.warnings[0].message).toContain('0,6 tấn/tháng');
    expect(res.body.message).toContain('cảnh báo');
    expect(config.thresholds[0].deliveryQtyKg).toBe(1000);
  });

  it('AC-SUP-09.3: DeliveryQtyKg bằng nhu cầu tháng (633) hoặc nhỏ hơn → không cảnh báo', async () => {
    for (const qty of [633, 500]) {
      const res = await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ deliveryQtyKg: qty }).expect(200);
      expect(res.body.data.warnings).toEqual([]);
    }
  });

  it('AC-SUP-09.3: cặp không có Forecast (nhu cầu tháng rỗng) → không cảnh báo, vẫn lưu', async () => {
    const res = await http().put(thresholdUrl(BD_NO_FC)).set(bearer(tok.planner)).send({ deliveryQtyKg: 50000 }).expect(200);
    expect(res.body.data.warnings).toEqual([]);
    expect(config.thresholds[0].deliveryQtyKg).toBe(50000);
  });

  it('AC-SUP-09.3: chỉ ghi Warning/Overstock (không có định mức) → không cảnh báo', async () => {
    const res = await http().put(thresholdUrl(BD_FC)).set(bearer(tok.planner)).send({ warningDays: 20 }).expect(200);
    expect(res.body.data.warnings).toEqual([]);
  });

  it.each(['factory', 'viewer'] as const)('AC-SUP-09.2: %s không có threshold.edit → 403 (PUT và DELETE), không ghi', async (who) => {
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok[who])).send({ overstockDays: 60 }).expect(403);
    await http().delete(thresholdUrl(BD_FC)).set(bearer(tok[who])).expect(403);
    expect(config.audit).toEqual([]);
  });

  it('AC-SUP-09.2: không token → 401', async () => {
    await http().put(thresholdUrl(BD_FC)).send({ overstockDays: 60 }).expect(401);
    await http().delete(thresholdUrl(BD_FC)).expect(401);
  });

  it('G5: PLANNER phạm vi ASSIGNED (chỉ BD) ghi đè hoặc xóa ngưỡng cặp HG → 403', async () => {
    await http().put(thresholdUrl(HG_PO)).set(bearer(tok.plannerBd)).send({ overstockDays: 60 }).expect(403);
    await http().delete(thresholdUrl(HG_PO)).set(bearer(tok.plannerBd)).expect(403);
    await http().put(thresholdUrl(BD_FC)).set(bearer(tok.plannerBd)).send({ overstockDays: 60 }).expect(200);
  });

  it('AC-SUP-09.2: cặp không có trong danh mục → 404', async () => {
    await http().put(thresholdUrl({ factoryId: BD_ID, materialId: 9999 })).set(bearer(tok.planner)).send({ overstockDays: 60 }).expect(404);
  });
});

describe('GET /config/thresholds (A5, GV-08)', () => {
  beforeEach(() => {
    config.thresholds.push(
      fakeThreshold({ thresholdId: 1, factoryId: BD_ID, factoryCode: 'BD', materialId: BD_FC.materialId, materialCode: '3400701', warningDays: 20, note: 'ghi chú một' }),
      fakeThreshold({ thresholdId: 2, factoryId: BD_ID, factoryCode: 'BD', materialId: BD_NO_FC.materialId, materialCode: '3800208', overstockDays: 60 }),
      fakeThreshold({ thresholdId: 3, factoryId: HG_ID, factoryCode: 'HG', materialId: HG_PO.materialId, materialCode: '3302060', safetyDays: 5 }),
    );
  });

  it('không token → 401; mọi vai trò đăng nhập đều xem được', async () => {
    await http().get('/api/v1/config/thresholds').expect(401);
    for (const who of ['admin', 'planner', 'viewer'] as const) {
      const res = await http().get('/api/v1/config/thresholds?pageSize=all').set(bearer(tok[who])).expect(200);
      expect(res.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 3, totalPages: 1 });
    }
  });

  it('phân trang 10 / 50 / 20 / tất cả, sắp xếp giảm dần, lọc nhà máy, tìm', async () => {
    const page = await http().get('/api/v1/config/thresholds?pageSize=10&sort=materialCode&order=desc').set(bearer(tok.viewer)).expect(200);
    expect(page.body.meta).toMatchObject({ pageSize: 10, totalItems: 3 });
    expect(page.body.data.map((t: { materialCode: string }) => t.materialCode)).toEqual(['3800208', '3400701', '3302060']);
    const byFactory = await http().get(`/api/v1/config/thresholds?factoryId=${BD_ID}`).set(bearer(tok.viewer)).expect(200);
    expect(byFactory.body.data).toHaveLength(2);
    const search = await http().get('/api/v1/config/thresholds?search=m%E1%BB%99t').set(bearer(tok.viewer)).expect(200);
    expect(search.body.data.map((t: { thresholdId: number }) => t.thresholdId)).toEqual([1]);
    for (const size of ['50', '20', 'all']) await http().get(`/api/v1/config/thresholds?pageSize=${size}`).set(bearer(tok.viewer)).expect(200);
  });

  it.each(['pageSize=15', 'sort=ghiChu', 'order=up', 'factoryId=0', 'factoryId=abc'])('tham số sai → 400: %s', async (q) => {
    await http().get(`/api/v1/config/thresholds?${q}`).set(bearer(tok.viewer)).expect(400);
  });

  it('G5: FACTORY (gán BD, HG) thấy cả 3; PLANNER ASSIGNED (BD) chỉ thấy 2 dòng BD, lọc nhà máy HG → 403', async () => {
    const own = await http().get('/api/v1/config/thresholds?pageSize=all').set(bearer(tok.plannerBd)).expect(200);
    expect(own.body.data.map((t: { factoryCode: string }) => t.factoryCode)).toEqual(['BD', 'BD']);
    await http().get(`/api/v1/config/thresholds?factoryId=${HG_ID}`).set(bearer(tok.plannerBd)).expect(403);
  });
});

describe('AppModule thật (không có CSDL): Swagger và Guard của F02b', () => {
  let real: INestApplication;
  beforeAll(async () => {
    real = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await real.init();
  });
  afterAll(async () => {
    await real?.close();
  });

  it('các route ghi và /config đã gắn Guard: không token → 401', async () => {
    const h = () => request(real.getHttpServer());
    await h().get('/api/v1/config/system').expect(401);
    await h().put('/api/v1/config/system').send({}).expect(401);
    await h().get('/api/v1/config/thresholds').expect(401);
    await h().put('/api/v1/config/thresholds/1/1').send({}).expect(401);
    await h().delete('/api/v1/config/thresholds/1/1').expect(401);
    await h().put('/api/v1/materials/1').send({}).expect(401);
    await h().put('/api/v1/suppliers/1').send({}).expect(401);
    await h().put('/api/v1/factory-materials/1/1/tracking').send({}).expect(401);
  });

  it('Swagger mô tả đúng 5 đường dẫn /config và 409 của BR-12b, BR-52', async () => {
    const spec = apiSpec(real) as {
      paths: Record<string, Record<string, { responses: Record<string, unknown> }>>;
    };
    expect(Object.keys(spec.paths).filter((p) => p.startsWith('/api/v1/config')).sort()).toEqual([
      '/api/v1/config/system',
      '/api/v1/config/thresholds',
      '/api/v1/config/thresholds/{factoryId}/{materialId}',
    ]);
    expect(Object.keys(spec.paths['/api/v1/config/system']).sort()).toEqual(['get', 'put']);
    expect(Object.keys(spec.paths['/api/v1/config/thresholds'])).toEqual(['get']);
    expect(Object.keys(spec.paths['/api/v1/config/thresholds/{factoryId}/{materialId}']).sort()).toEqual(['delete', 'put']);
    expect(Object.keys(spec.paths['/api/v1/config/system'].put.responses)).toContain('409');
    expect(Object.keys(spec.paths['/api/v1/factory-materials/{factoryId}/{materialId}/tracking'].put.responses)).toContain('409');
  });
});
