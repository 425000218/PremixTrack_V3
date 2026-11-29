// E2E POST /api/v1/delivery-plans/snapshots (AC-DEL-02.11): lưu ảnh "Chụp lịch" vào thư mục máy chủ qua HTTP thật (Controller, multer, Guard quyền,
// Service, bộ lưu đĩa thật). SNAPSHOT_EXPORT_DIR trỏ vào thư mục tạm của test, xóa sau test. Không CSDL (repository kế hoạch là bản giả).
import 'reflect-metadata';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppClock } from '../../src/common/time/app-clock.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { BcryptPasswordHasher } from '../../src/modules/auth/infrastructure/bcrypt-password-hasher.js';
import { InMemoryLoginAttemptStore, InMemoryTokenRevocationStore } from '../../src/modules/auth/infrastructure/in-memory-stores.js';
import { JwtTokenService } from '../../src/modules/auth/infrastructure/jwt-token.service.js';
import { AUTH_USER_REPOSITORY, LOGIN_ATTEMPT_STORE, PASSWORD_HASHER, REFRESH_TOKEN_REPOSITORY, TOKEN_REVOCATION_STORE, TOKEN_SERVICE } from '../../src/modules/auth/ports.js';
import { DELIVERY_PLAN_CONTROLLERS, DELIVERY_PLAN_SERVICES } from '../../src/modules/delivery-plan/delivery-plan.module.js';
import { DELIVERY_PLAN_REPOSITORY } from '../../src/modules/delivery-plan/ports.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, FakeClock, FakeRefreshTokenRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeDeliveryPlanRepository } from '../support/deliveryPlanFakes.js';
import { FAKE_FACTORY_IDS, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-snap-abcdefghij';
const PASSWORD = 'snap-pass-1';
const ID = { planner: 3, factory: 4, viewer: 5, none: 9 } as const;
type Who = keyof typeof ID;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 1, 2, 3]);
const WEEK = '2026-11-23';
const DAY = '29-11-2026'; // "hôm nay" của FakeClock theo Asia/Ho_Chi_Minh

let app: INestApplication;
let root: string;
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const post = (who: Who | null, label: string, content: Buffer = PNG, name = 'anh.png', weekStart = WEEK) => {
  let req = http().post('/api/v1/delivery-plans/snapshots');
  if (who) req = req.set({ Authorization: `Bearer ${tok[who]}` });
  return req.field('label', label).field('weekStart', weekStart).attach('file', content, name);
};
const files = async () => (await readdir(root, { recursive: true })).map((f) => f.split(path.sep).join('/')).sort();

beforeAll(async () => {
  root = await mkdtemp(path.join(os.tmpdir(), 'pt-snap-e2e-'));
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  process.env.SNAPSHOT_EXPORT_DIR = root;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const none = fakeUser(ID.none, 'snap.none', 'VIEWER', hash);
  none.user.permissions = []; // tài khoản không có delivery-plan.view (quyền đọc từ "CSDL" mỗi request, A6)
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.planner, 'snap.planner', 'PLANNER', hash),
    fakeUser(ID.factory, 'snap.factory', 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
    fakeUser(ID.viewer, 'snap.viewer', 'VIEWER', hash),
    none,
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...DELIVERY_PLAN_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: DELIVERY_PLAN_REPOSITORY, useValue: new FakeDeliveryPlanRepository([], [], [], '2026-11-26', assigned) },
      { provide: POSITION_REPOSITORY, useValue: new FakePositionRepository() },
      { provide: AppClock, useValue: new FakeClock(Date.parse('2026-11-29T03:00:00Z')) },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...POSITION_SERVICES,
      ...DELIVERY_PLAN_SERVICES,
    ],
  })
  class SnapshotTestModule {}

  app = configureApp(await NestFactory.create(SnapshotTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const username = { planner: 'snap.planner', factory: 'snap.factory', viewer: 'snap.viewer', none: 'snap.none' }[who];
    const res = await http().post('/api/v1/auth/login').send({ username, password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
  delete process.env.SNAPSHOT_EXPORT_DIR;
  await rm(root, { recursive: true, force: true });
});

describe('POST /delivery-plans/snapshots (AC-DEL-02.11)', () => {
  it('AC-DEL-02.11: chưa đăng nhập → 401, không ghi file', async () => {
    await post(null, 'S1').expect(401);
    expect(await files()).toEqual([]);
  });

  it('AC-DEL-02.11: thiếu quyền delivery-plan.view → 403, không ghi file', async () => {
    const res = await post('none', 'S1').expect(403);
    expect(res.body.success).toBe(false);
    expect(await files()).toEqual([]);
  });

  it('AC-DEL-02.11: quyền xem (PLANNER, FACTORY, VIEWER) lưu được; trả đường dẫn tương đối; trùng tên thêm -2; không ghi nhật ký CSDL', async () => {
    const a = await post('planner', 'VL00007').expect(201);
    expect(a.body).toMatchObject({ success: true, data: { folder: DAY, fileName: 'lich-giao-VL00007-20261123.png', path: `${DAY}/lich-giao-VL00007-20261123.png` } });
    expect(JSON.stringify(a.body)).not.toContain(root); // không lộ thư mục gốc
    const b = await post('factory', 'VL00007').expect(201);
    expect(b.body.data.fileName).toBe('lich-giao-VL00007-20261123-2.png');
    await post('viewer', 'Khoáng').expect(201);
    expect(await files()).toEqual([DAY, `${DAY}/lich-giao-Khoang-20261123.png`, `${DAY}/lich-giao-VL00007-20261123-2.png`, `${DAY}/lich-giao-VL00007-20261123.png`]);
    expect([...(await readFile(path.join(root, DAY, 'lich-giao-VL00007-20261123.png')))]).toEqual([...PNG]);
    expect(audit.entries.filter((e) => e.action !== 'auth.login')).toEqual([]); // như FE: không ghi sys_Audit_Log
  });

  it('AC-DEL-02.11: tên file độc hại bị chặn → 400, không file nào ra ngoài thư mục gốc', async () => {
    const before = await files();
    for (const label of ['../../evil', '..', 'a/b', 'a\\b', 'C:evil', 'x*?', '']) {
      const res = await post('planner', label).expect(400);
      expect(res.body.error.code, label).toBe('VALIDATION_ERROR');
    }
    // tên file gửi kèm (originalname) không được dùng: đặt tên độc hại vẫn ra tên do server dựng
    const res = await post('planner', 'S9', PNG, '../../../evil.png').expect(201);
    expect(res.body.data.fileName).toBe('lich-giao-S9-20261123.png');
    expect((await files()).filter((f) => !before.includes(f))).toEqual([`${DAY}/lich-giao-S9-20261123.png`]);
    expect((await readdir(path.dirname(root))).some((f) => f.startsWith('evil'))).toBe(false);
  });

  it('AC-DEL-02.11: không phải PNG, không có file, weekStart sai → 400; > 8 MB → 413', async () => {
    await post('planner', 'S1', Buffer.from('<svg onload="x">'), 'a.png').expect(400);
    await post('planner', 'S1', PNG, 'a.png', '2026-11-24').expect(400); // Thứ 3
    await post('planner', 'S1', PNG, 'a.png', 'abc').expect(400);
    await http().post('/api/v1/delivery-plans/snapshots').set({ Authorization: `Bearer ${tok.planner}` }).field('label', 'S1').field('weekStart', WEEK).expect(400);
    const big = Buffer.alloc(8 * 1024 * 1024 + 10);
    PNG.copy(big);
    const res = await post('planner', 'S1', big).expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
