// E2E module Vị thế (F04a: US-POS-01, US-VIE-02) qua HTTP thật: Controller, DTO, Guard toàn cục (position.view), Service,
// domain/calculatePosition, JWT, Exception Filter thật; repository vị thế là bản giả trong bộ nhớ (10 cặp của fixture đáp án).
// Không cần CSDL; SP kiểm ở tests/db/position.db.test.ts và tests/unit/positionSqlContract.test.ts.
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import * as XLSX from 'xlsx';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { ReadCacheRegistry } from '../../src/common/cache/read-cache-registry.js';
import { CommonModule } from '../../src/common/common.module.js';
import { AppClock } from '../../src/common/time/app-clock.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
import { REFRESH_TOKEN_REPOSITORY } from '../../src/modules/auth/ports.js';
import { FakeRefreshTokenRepository } from '../support/authFakes.js';
import { AUTH_SERVICES } from '../../src/modules/auth/auth.module.js';
import { AuthController } from '../../src/modules/auth/controllers/auth.controller.js';
import { hasPermission } from '../../src/modules/auth/domain/permissions.js';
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
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_CONTROLLERS, POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FAKE_C, FAKE_CONFIG, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-pos-abcdef';
const PASSWORD = 'position-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, noPosition: 7 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'pos.admin',
  planner: 'pos.planner',
  factory: 'pos.factory',
  viewer: 'pos.viewer',
  noPosition: 'pos.khongvithe',
};

let app: INestApplication;
/** Dữ liệu thô của repository giả: ca "Có tồn khóa" thêm lệnh khóa tạm vào đây. */
const repoPairs = fixturePairs();
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
const idOf = (factoryCode: string, materialCode: string) => {
  const p = fixturePairs().find((x) => x.factoryCode === factoryCode && x.materialCode === materialCode)!;
  return `factoryId=${p.factoryId}&materialId=${p.materialId}`;
};

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    // Tài khoản FACTORY được gán nhà máy 4 (HG).
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò KHÔNG có position.view.
  const base = fakeUser(ID.noPosition, USERNAME.noPosition, 'VIEWER', hash);
  auth.users.set(ID.noPosition, { ...base, user: { ...base.user, role: 'NO_POSITION', roleName: 'Không có vị thế', permissions: ['dashboard.view'] } });

  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];
  const positions = new FakePositionRepository(undefined, repoPairs, assigned);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...POSITION_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: POSITION_REPOSITORY, useValue: positions },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...POSITION_SERVICES,
    ],
  })
  class PositionTestModule {}

  app = configureApp(await NestFactory.create(PositionTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

type Row = { factoryCode: string; materialCode: string; level: string; doi: number | null; availableKg: number; dataWarnings: string[] };

describe('quyền và đăng nhập', () => {
  it('AC-POS-01.1: không token → 401 cho danh sách, chi tiết, ngày chốt', async () => {
    await http().get('/api/v1/position').expect(401);
    await http().get(`/api/v1/position/detail?${idOf('HG', '3400225')}`).expect(401);
    await http().get('/api/v1/position/snapshot-dates').expect(401);
  });

  it('AC-POS-01.1: vai trò thiếu position.view → 403 cho danh sách và chi tiết, nhưng vẫn xem được ngày chốt', async () => {
    const list = await http().get('/api/v1/position').set(bearer(tok.noPosition)).expect(403);
    expect(list.body.error.code).toBe('FORBIDDEN');
    await http().get(`/api/v1/position/detail?${idOf('HG', '3400225')}`).set(bearer(tok.noPosition)).expect(403);
    await http().get('/api/v1/position/snapshot-dates').set(bearer(tok.noPosition)).expect(200);
  });
});

describe('GET /position (US-POS-01)', () => {
  it('AC-POS-01.1: ADMIN thấy 10 dòng, mức và DOI khớp đáp án tính tay, có meta', async () => {
    const res = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 10, totalPages: 1 });
    const row = (f: string, m: string) => (res.body.data as Row[]).find((r) => r.factoryCode === f && r.materialCode === m)!;
    expect(row('BD2', '3300801')).toMatchObject({ level: 'CRITICAL', doi: 4.2, availableKg: expect.any(Number) });
    expect(row('HG', '3400225')).toMatchObject({ level: 'WARNING', doi: 9.1 });
    expect(row('BD', '3400701')).toMatchObject({ level: 'OVERSTOCK', doi: 90.4 });
    expect(row('BD', '3800208')).toMatchObject({ level: 'NO_DEMAND', doi: null, dataWarnings: ['MISSING_FORECAST'] });
  });

  it('AC-POS-01.20 (BR-55): mỗi dòng và chi tiết cặp có forecastSource (DEFAULT khi có dự báo, null khi không có)', async () => {
    const list = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200);
    const row = (f: string, m: string) => (list.body.data as Row[]).find((r) => r.factoryCode === f && r.materialCode === m)! as Row & { forecastSource: string | null };
    expect(row('BD2', '3300801').forecastSource).toBe('DEFAULT');
    expect(row('BD', '3800208').forecastSource).toBeNull(); // không có dự báo
    const detail = await http().get(`/api/v1/position/detail?${idOf('BD2', '3300801')}`).set(bearer(tok.admin)).expect(200);
    expect(detail.body.data.position.forecastSource).toBe('DEFAULT');
  });

  it('AC-POS-01.1, AC-POS-01.71: mặc định sắp nhà máy rồi mã NL (chủ dự án duyệt 27/11/2026, trước là mức nặng trước); sort=level vẫn mức nặng trước; mặc định 20 dòng/trang', async () => {
    const res = await http().get('/api/v1/position').set(bearer(tok.planner)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, totalItems: 10, totalPages: 1 });
    const keys = (res.body.data as Row[]).map((r) => [r.factoryCode, r.materialCode] as const);
    const sorted = [...keys].sort((a, b) => a[0].localeCompare(b[0], 'vi') || a[1].localeCompare(b[1], 'vi'));
    expect(keys).toEqual(sorted);
    const byLevel = await http().get('/api/v1/position?sort=level&order=asc').set(bearer(tok.planner)).expect(200);
    expect((byLevel.body.data as Row[])[0].level).toBe('CRITICAL');
    expect((byLevel.body.data as Row[]).at(-1)!.level).toBe('NO_DEMAND');
  });

  it('AC-POS-01.70: GET /position/summary cùng bộ lọc với danh sách: số dòng khớp meta, lọc mức thì tổng đổi theo; không token 401, thiếu quyền 403', async () => {
    const all = await http().get('/api/v1/position/summary').set(bearer(tok.admin)).expect(200);
    const list = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200);
    expect(all.body.data.rowCount).toBe(list.body.meta.totalItems);
    const sumAvailable = (list.body.data as Row[]).reduce((t, r) => t + r.availableKg, 0);
    expect(all.body.data.availableKg).toBeCloseTo(sumAvailable, 2);
    const critical = await http().get('/api/v1/position/summary?level=CRITICAL').set(bearer(tok.admin)).expect(200);
    expect(critical.body.data.rowCount).toBe(4);
    expect(typeof all.body.data.pacePct).toBe('number');
    await http().get('/api/v1/position/summary').expect(401);
    await http().get('/api/v1/position/summary').set(bearer(tok.noPosition)).expect(403);
  });

  it('AC-POS-01.2: lọc mức, nhà máy, cờ, tìm, sắp xếp, phân trang qua query', async () => {
    const critical = await http().get('/api/v1/position?level=CRITICAL&pageSize=all').set(bearer(tok.admin)).expect(200);
    expect((critical.body.data as Row[]).every((r) => r.level === 'CRITICAL')).toBe(true);
    expect(critical.body.data).toHaveLength(4);

    const flag = await http().get('/api/v1/position?flag=MISSING_SOH&pageSize=all').set(bearer(tok.admin)).expect(200);
    expect(flag.body.data).toHaveLength(2);

    const factory = await http().get(`/api/v1/position?factoryId=${FAKE_FACTORY_IDS.BD2}&pageSize=all`).set(bearer(tok.admin)).expect(200);
    expect((factory.body.data as Row[]).every((r) => r.factoryCode === 'BD2')).toBe(true);

    const search = await http().get('/api/v1/position?search=3800208').set(bearer(tok.admin)).expect(200);
    expect((search.body.data as Row[]).map((r) => r.materialCode)).toEqual(['3800208']);

    const sorted = await http().get('/api/v1/position?sort=doi&order=desc&pageSize=10').set(bearer(tok.admin)).expect(200);
    expect((sorted.body.data as Row[])[0].doi).toBe(90.4);
    expect(sorted.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: 10, totalPages: 1 });
  });

  it.each(['pageSize=7', 'sort=mo-ta', 'level=XANH', 'flag=LA_CO', 'snapshotDate=2026/10/05', 'factoryId=abc', 'materialGroup=Khac'])(
    'AC-POS-01.2: tham số sai → 400: %s',
    async (q) => {
      const res = await http().get(`/api/v1/position?${q}`).set(bearer(tok.admin)).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    },
  );

  const rowsOf = async (query: string) => (await http().get(`/api/v1/position?pageSize=all${query}`).set(bearer(tok.admin)).expect(200)).body.data as (Row & { blockedKg: number })[];
  const idsOf = (rows: Row[]) => rows.map((r) => `${r.factoryCode}/${r.materialCode}`);

  it('AC-POS-01.72: level=A,B trả cặp thuộc một trong hai mức (= hợp của từng mức); giá trị đơn vẫn chạy; tham số lặp cũng được', async () => {
    const all = await rowsOf('');
    const both = await rowsOf('&level=CRITICAL,WARNING');
    expect(idsOf(both)).toEqual(idsOf(all.filter((r) => r.level === 'CRITICAL' || r.level === 'WARNING')));
    expect(both).toHaveLength((await rowsOf('&level=CRITICAL')).length + (await rowsOf('&level=WARNING')).length);
    expect((await rowsOf('&level=CRITICAL')).length).toBe(4);
    expect(idsOf(await rowsOf('&level=CRITICAL&level=WARNING'))).toEqual(idsOf(both));
    expect(idsOf(await rowsOf('&level=CRITICAL%2C%20WARNING')), 'có khoảng trắng sau dấu phẩy').toEqual(idsOf(both));
  });

  it.each(['level=CRITICAL,XANH', 'level=', 'level=,', 'level=critical', 'blocked=1', 'blocked=co', 'blocked=', 'blocked=true&blocked=false'])(
    'AC-POS-01.72, AC-POS-01.73: giá trị lạ → 400 ở danh sách, hàng tổng, Excel: %s',
    async (q) => {
      for (const route of ['', '/summary', '/export']) {
        const res = await http().get(`/api/v1/position${route}?${q}`).set(bearer(tok.admin)).expect(400);
        expect(res.body.error.code).toBe('VALIDATION_ERROR');
      }
    },
  );

  /**
   * Thêm lệnh khóa 1 kg cho vài cặp của repository giả rồi trả lại như cũ (fixture đáp án không có lượng khóa). Sửa thẳng repository
   * không đi qua request ghi nên phải tự xóa cache vị thế, như việc POST /blocks làm qua InvalidateReadCacheInterceptor.
   */
  const withBlocks = async (keys: string[], run: () => Promise<void>) => {
    const targets = repoPairs.filter((p) => keys.includes(`${p.factoryCode}/${p.materialCode}`));
    expect(targets).toHaveLength(keys.length);
    const before = targets.map((p) => p.blocks);
    targets.forEach((p, i) => (p.blocks = [{ blockId: 9000 + i, blockedKg: 1, reason: 'Chờ kiểm nghiệm', startDate: '2026-10-01', endDate: null }]));
    app.get(ReadCacheRegistry).invalidateAll();
    try {
      await run();
    } finally {
      targets.forEach((p, i) => (p.blocks = before[i]));
      app.get(ReadCacheRegistry).invalidateAll();
    }
  };

  it('AC-POS-01.73: blocked=true chỉ trả cặp blockedKg > 0, cộng dồn với level; blocked=false không lọc', async () => {
    expect(await rowsOf('&blocked=true'), 'fixture chưa khóa gì').toEqual([]);
    await withBlocks(['BD2/3300801', 'HG/3400225'], async () => {
      const blocked = await rowsOf('&blocked=true');
      expect(idsOf(blocked).sort()).toEqual(['BD2/3300801', 'HG/3400225']);
      expect(blocked.every((r) => r.blockedKg > 0)).toBe(true);
      expect(idsOf(await rowsOf('&blocked=true&level=CRITICAL'))).toEqual(['BD2/3300801']);
      expect(await rowsOf('&blocked=false')).toHaveLength(10);
    });
  });

  it('AC-POS-01.72, AC-POS-01.73: hàng tổng và file Excel cùng tập dòng với danh sách khi lọc nhiều mức và có tồn khóa', async () => {
    await withBlocks(['BD2/3300801', 'HG/3400225', 'BD/3400701'], async () => {
      const q = 'level=CRITICAL,WARNING&blocked=true';
      const list = await rowsOf(`&${q}`);
      expect(idsOf(list).sort()).toEqual(['BD2/3300801', 'HG/3400225']);
      const sum = (await http().get(`/api/v1/position/summary?${q}`).set(bearer(tok.admin)).expect(200)).body.data as { rowCount: number; blockedKg: number; availableKg: number };
      expect([sum.rowCount, sum.blockedKg]).toEqual([2, 2]);
      expect(sum.availableKg).toBeCloseTo(list.reduce((t, r) => t + r.availableKg, 0), 2);
      const file = await http()
        .get(`/api/v1/position/export?${q}&columns=factoryCode,materialCode`)
        .set(bearer(tok.admin))
        .buffer(true)
        .parse((res, done) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const wb = XLSX.read(file.body as Buffer, { type: 'buffer' });
      const table = XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, blankrows: false });
      expect(table.slice(2).map((r) => `${r[0]}/${r[1]}`)).toEqual(idsOf(list));
    });
  });

  it('AC-POS-01.1: ngày chốt chưa nạp → 404; ngày đã nạp → 200', async () => {
    const miss = await http().get('/api/v1/position?snapshotDate=2026-09-01').set(bearer(tok.admin)).expect(404);
    expect(miss.body.error.code).toBe('NOT_FOUND');
    await http().get('/api/v1/position?snapshotDate=2026-10-04').set(bearer(tok.admin)).expect(200);
  });

  it('AC-POS-01.4: FACTORY (HG) chỉ nhận dòng HG; gọi nhà máy khác → 403, không có dữ liệu', async () => {
    const res = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect((res.body.data as Row[]).length).toBeGreaterThan(0);
    expect((res.body.data as Row[]).every((r) => r.factoryCode === 'HG')).toBe(true);
    const other = await http().get(`/api/v1/position?factoryId=${FAKE_FACTORY_IDS.BD}`).set(bearer(tok.factory)).expect(403);
    expect(other.body.data).toBeUndefined();
    expect(other.body.error.code).toBe('FORBIDDEN');
  });
});

describe('GET /position/detail (US-POS-01)', () => {
  it('AC-POS-01.3: chi tiết có thành phần tính, ngưỡng, dòng PO, TO, lệnh khóa, phiếu nhận sau C', async () => {
    const res = await http().get(`/api/v1/position/detail?${idOf('BD2', '3300801')}`).set(bearer(tok.admin)).expect(200);
    expect(res.body.data.snapshotDate).toBe(FAKE_C);
    expect(res.body.data.position).toMatchObject({ factoryCode: 'BD2', level: 'CRITICAL', doi: 4.2 });
    expect(res.body.data.position.thresholds).toEqual({ criticalDays: 7, warningDays: 15, overstockDays: 90, source: 'LOW_USAGE' });
    expect(Object.keys(res.body.data.lines).sort()).toEqual(['blocks', 'inTransit', 'pendingTransfers', 'purchaseOrders', 'receiptsAfter']);
    expect(res.body.data.lines.purchaseOrders[0]).toMatchObject({ remainingKg: 120, lateReceipt: false });
    expect(res.body.data.poAgeBasis).toMatchObject({ reference: 'SNAPSHOT', lateMonths: 3 });
  });

  it('AC-POS-01.4: FACTORY (HG) mở chi tiết cặp của BD → 403; cặp của HG → 200', async () => {
    await http().get(`/api/v1/position/detail?${idOf('BD', '3400701')}`).set(bearer(tok.factory)).expect(403);
    await http().get(`/api/v1/position/detail?${idOf('HG', '3400225')}`).set(bearer(tok.factory)).expect(200);
  });

  it('thiếu hoặc sai factoryId, materialId → 400; cặp không có → 404; ngày chưa nạp → 404', async () => {
    await http().get('/api/v1/position/detail').set(bearer(tok.admin)).expect(400);
    await http().get('/api/v1/position/detail?factoryId=4&materialId=x').set(bearer(tok.admin)).expect(400);
    await http().get(`/api/v1/position/detail?factoryId=${FAKE_FACTORY_IDS.HG}&materialId=424242`).set(bearer(tok.admin)).expect(404);
    await http().get(`/api/v1/position/detail?${idOf('HG', '3400225')}&snapshotDate=2026-09-01`).set(bearer(tok.admin)).expect(404);
  });
});

describe('GET /position/snapshot-dates và quyền chỉ đọc của VIEWER (US-VIE-02)', () => {
  it('AC-POS-01.1: mọi người đã đăng nhập xem được ngày chốt, mới nhất trước', async () => {
    const res = await http().get('/api/v1/position/snapshot-dates').set(bearer(tok.viewer)).expect(200);
    expect(res.body.data).toEqual([FAKE_C, '2026-10-04']);
  });

  it('AC-VIE-02.1: VIEWER thấy mọi nhà máy, lọc, tìm, sắp xếp, phân trang', async () => {
    const all = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.viewer)).expect(200);
    expect(new Set((all.body.data as Row[]).map((r) => r.factoryCode)).size).toBeGreaterThan(1);
    const level = await http().get('/api/v1/position?level=OVERSTOCK&sort=doi&order=asc&pageSize=10').set(bearer(tok.viewer)).expect(200);
    expect((level.body.data as Row[]).map((r) => r.doi)).toEqual([85.2, 90.4]);
    await http().get(`/api/v1/position/detail?${idOf('BD2', '3300801')}`).set(bearer(tok.viewer)).expect(200);
  });

  it('AC-VIE-02.2: VIEWER không có quyền sửa nhu cầu, khóa, kế hoạch giao; module vị thế không có route ghi', async () => {
    const me = await http().get('/api/v1/auth/me').set(bearer(tok.viewer)).expect(200);
    const user = { permissions: me.body.data.permissions as string[] } as Parameters<typeof hasPermission>[0];
    for (const code of ['demand-override.edit', 'block.create', 'block.release', 'delivery-plan.edit'] as const) {
      expect(hasPermission(user, code), code).toBe(false);
    }
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
      await http()[method]('/api/v1/position').set(bearer(tok.viewer)).expect(404);
    }
  });
});

describe('GET /position/detail — dự phóng tồn 28 ngày (F04c, BR-34, BR-34a)', () => {
  type Proj = {
    horizonDays: number;
    safetyKg: number;
    days: { date: string; stock1Kg: number; stock2Kg: number; suggestedKg: number; state1: string }[];
    tier1: { stockoutDate: string | null; needByDate: string | null };
    tier2: { needByDate: string | null; orderByMissing: string | null; sourceShortage: unknown };
    deliveries: { date: string }[];
    belowSafetyAtC: boolean;
  };
  const detail = async (code: string, material: string) => {
    const res = await http().get(`/api/v1/position/detail?${idOf(code, material)}`).set(bearer(tok.viewer)).expect(200);
    return res.body.data as { position: { dailyKg: number; availableKg: number }; projection: Proj | null };
  };

  it('AC-POS-01.3: có 28 ngày liên tiếp từ C+1; tồn(t) = khả dụng + về − t·d (tầng 1, không PO nên tầng 2 có đề xuất)', async () => {
    const d = await detail('BD2', '3300801');
    const p = d.projection!;
    expect(p.horizonDays).toBe(28);
    expect(p.days).toHaveLength(28);
    expect(p.days[0].date).toBe('2026-10-06');
    expect(p.days[27].date).toBe('2026-11-02');
    // Không kế hoạch, không TO đi đường ở cặp này hoặc đã tính trong inTransitKg: kiểm nhịp trừ d mỗi ngày giữa hai ngày liền nhau không có hàng về
    const a = p.days[5];
    const b = p.days[6];
    expect(Math.round((a.stock1Kg - b.stock1Kg) * 1e6) / 1e6).toBeCloseTo(d.position.dailyKg, 0);
    expect(p.belowSafetyAtC).toBe(true); // BD2 mức CRITICAL: tồn khả dụng đã dưới mức an toàn → mốc cần hàng về là C
    expect(p.tier1.needByDate).toBe(FAKE_C);
  });

  it('AC-LOC-01.1: VIEWER xem được dự phóng (position.view); cặp không nhu cầu (NO_DEMAND) → projection null', async () => {
    const rows = (await http().get('/api/v1/position?pageSize=all&level=NO_DEMAND').set(bearer(tok.viewer)).expect(200)).body.data as Row[];
    expect(rows.length).toBeGreaterThan(0);
    const r = rows[0];
    const d = await detail(r.factoryCode, r.materialCode);
    expect(d.projection).toBeNull();
  });
});

// ---- US-POS-03: GET /position/export (xuất Excel vị thế) ----
describe('GET /position/export (US-POS-03)', () => {
  const binary = (res: request.Response, done: (err: Error | null, body: Buffer) => void) => {
    const chunks: Buffer[] = [];
    res.on('data', (c: Buffer) => chunks.push(c));
    res.on('end', () => done(null, Buffer.concat(chunks)));
  };
  /** Gọi export và đọc lại file bằng xlsx (cellNF để thấy định dạng ngày). */
  const exportSheet = async (who: Who, query = '') => {
    const res = await http().get(`/api/v1/position/export${query}`).set(bearer(tok[who])).buffer(true).parse(binary).expect(200);
    const wb = XLSX.read(res.body as Buffer, { type: 'buffer', cellNF: true });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const table = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, blankrows: false });
    return { res, ws, table };
  };
  const listAll = async (who: Who, query = '') =>
    ((await http().get(`/api/v1/position?pageSize=all${query}`).set(bearer(tok[who])).expect(200)).body.data as (Row & { materialName: string; sohKg: number })[]);

  it('AC-POS-03.3: không token → 401; thiếu position.view → 403', async () => {
    await http().get('/api/v1/position/export').expect(401);
    const res = await http().get('/api/v1/position/export').set(bearer(tok.noPosition)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-POS-03.1: 200 là file xlsx tên vi-the-<yyyyMMdd của ngày chốt>.xlsx; hàng 1 ngày chốt và thời điểm xuất theo APP_TIMEZONE; hàng 2 tiêu đề', async () => {
    const { res, ws, table } = await exportSheet('planner', '?columns=factoryCode,materialCode,level,doi');
    expect(res.headers['content-type']).toContain('spreadsheetml.sheet');
    expect(res.headers['content-disposition']).toBe(`attachment; filename="vi-the-${FAKE_C.replaceAll('-', '')}.xlsx"`);
    const [y, m, d] = FAKE_C.split('-');
    // FakeClock: FAKE_C 03:00 UTC = 10:00 giờ Việt Nam.
    expect(table[0]).toEqual(['Ngày chốt', expect.any(Date), 'Xuất lúc', `${d}/${m}/${y} 10:00`]);
    expect(ws.B1.z).toBe('dd/mm/yyyy');
    expect(table[1]).toEqual(['Nhà máy', 'Mã NL', 'Mức', 'DOI (ngày)']);
  });

  it('AC-POS-03.1, AC-POS-03.2: mọi dòng của GET /position (mọi trang), cùng thứ tự, cùng số; DOI, SOH là ô số', async () => {
    const list = await listAll('admin');
    const { ws, table } = await exportSheet('admin', '?columns=materialCode,sohKg,doi,level&pageSize=10&page=2');
    expect(table).toHaveLength(2 + list.length);
    expect(list).toHaveLength(10);
    const body = table.slice(2) as [string, number, number | undefined, string][];
    expect(body.map((r) => r[0])).toEqual(list.map((r) => r.materialCode));
    expect(body.map((r) => r[1])).toEqual(list.map((r) => r.sohKg));
    expect(body.map((r) => r[2] ?? null)).toEqual(list.map((r) => r.doi));
    expect(ws.B3.t).toBe('n');
    expect(body.map((r) => r[3])).toEqual(list.map((r) => ({ CRITICAL: 'Nguy cấp', WARNING: 'Cảnh báo', OVERSTOCK: 'Tồn dư', BALANCED: 'Cân đối', NO_DEMAND: 'Không nhu cầu' })[r.level]));
  });

  it('AC-POS-03.1: bộ lọc, ô tìm và cách sắp xếp đi theo; ngôn ngữ en đổi tiêu đề và chữ mức', async () => {
    const listed = await listAll('admin', '&level=CRITICAL&sort=doi&order=desc');
    const { table } = await exportSheet('admin', '?level=CRITICAL&sort=doi&order=desc&lang=en&columns=materialCode,level');
    expect(table[1]).toEqual(['Material code', 'Level']);
    expect((table.slice(2) as string[][]).map((r) => r[0])).toEqual(listed.map((r) => r.materialCode));
    expect((table.slice(2) as string[][]).every((r) => r[1] === 'Critical')).toBe(true);
    const searched = await exportSheet('admin', '?search=3800208&columns=materialCode');
    expect(searched.table.slice(2)).toEqual([['3800208']]);
  });

  it('AC-POS-03.3: FACTORY (HG) chỉ có dòng HG; nhà máy khác → 403', async () => {
    const { table } = await exportSheet('factory', '?columns=factoryCode');
    const rows = (table.slice(2) as string[][]).map((r) => r[0]);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((c) => c === 'HG')).toBe(true);
    const other = await http().get(`/api/v1/position/export?factoryId=${FAKE_FACTORY_IDS.BD}`).set(bearer(tok.factory)).expect(403);
    expect(other.body.error.code).toBe('FORBIDDEN');
  });

  it('AC-POS-03.4: bộ lọc không còn dòng vẫn ra file hợp lệ chỉ có hàng thông tin và tiêu đề (nút ở giao diện tắt)', async () => {
    const { table } = await exportSheet('admin', '?search=khong-co-ma-nay&columns=materialCode');
    expect(table).toHaveLength(2);
  });

  it.each(['columns=materialCode,khong-co', 'columns=materialCode,materialCode', 'lang=fr', 'level=XANH', 'sort=mo-ta', 'snapshotDate=2026/10/05'])('AC-POS-03.5: tham số sai → 400, không trả file: %s', async (q) => {
    const res = await http().get(`/api/v1/position/export?${q}`).set(bearer(tok.admin)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('AC-POS-03.5: ngày chốt chưa nạp → 404 (gói lỗi JSON, không phải file)', async () => {
    const res = await http().get('/api/v1/position/export?snapshotDate=2026-09-01').set(bearer(tok.admin)).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

describe('Server-Timing và cache vị thế qua HTTP (AC-POS-01.83 → .85)', () => {
  const loads = () => (app.get(POSITION_REPOSITORY) as FakePositionRepository).loads.length;

  it('AC-POS-01.83, AC-POS-01.84: header Server-Timing có mốc sql/pos-domain/pos-cache; lần hai lấy từ cache, không chạy lại SP', async () => {
    app.get(ReadCacheRegistry).invalidateAll();
    const before = loads();
    const first = await http().get('/api/v1/position').set(bearer(tok.admin)).expect(200);
    expect(first.headers['server-timing']).toMatch(/pos-cache;desc="miss"/);
    expect(first.headers['server-timing']).toMatch(/pos-domain;dur=\d+(\.\d)?/);
    const second = await http().get('/api/v1/position/summary').set(bearer(tok.admin)).expect(200);
    expect(second.headers['server-timing']).toMatch(/pos-cache;desc="hit"/);
    expect(second.headers['server-timing']).not.toMatch(/pos-domain/);
    expect(loads()).toBe(before + 1);
    // Chỉ tên mốc + số ms: không lộ tên SP, tham số, ngày chốt.
    expect(first.headers['server-timing']).not.toMatch(/usp_|snapshot|factory|\d{4}-\d{2}-\d{2}/i);
  });

  it('AC-POS-01.85: request ghi (kể cả lỗi 401) xóa cache → lần đọc sau tính lại; số vẫn đúng', async () => {
    await http().get('/api/v1/position').set(bearer(tok.admin)).expect(200);
    const before = loads();
    await http().post('/api/v1/auth/login').send({ username: USERNAME.viewer, password: 'sai-mat-khau' }).expect(401);
    const after = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200);
    expect(after.headers['server-timing']).toMatch(/pos-cache;desc="miss"/);
    expect(loads()).toBe(before + 1);
    expect(after.body.meta.totalItems).toBe(10);
  });

  it('AC-POS-01.86 (G5): người FACTORY đọc sau ADMIN (cache đang giữ đủ 10 dòng) vẫn chỉ thấy nhà máy được gán', async () => {
    await http().get('/api/v1/position?pageSize=all').set(bearer(tok.admin)).expect(200);
    const res = await http().get('/api/v1/position?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect((res.body.data as Row[]).every((r) => r.factoryCode === 'HG')).toBe(true);
    expect(res.headers['server-timing']).toMatch(/pos-cache;desc="(miss|hit)"/);
  });
});

// TO chờ xuất, chờ về (BR-81, BR-82): hai cặp tạm D (DN) và X (HG) cùng nguyên liệu, thêm vào repository giả rồi gỡ ra.
// Tồn D 5.000 kg, 100 kg/ngày (dự báo = 100 × StandardMonthDays); TO Created 200 kg D → X xuất 04/10 (trước hôm nay = ngày chốt 05/10) và 800 kg xuất 07/10.
describe('TO chờ xuất, chờ về (AC-POS-01.94 → .103)', () => {
  const MATERIAL = 999;
  const pair = (factoryCode: 'DN' | 'HG', sohKg: number, plannedTransfers: ReturnType<typeof fixturePairs>[number]['plannedTransfers']) => ({
    ...fixturePairs()[0],
    factoryId: FAKE_FACTORY_IDS[factoryCode],
    factoryCode,
    materialId: MATERIAL,
    materialCode: 'TOCHO',
    sohKg,
    forecastMonthKg: 100 * FAKE_CONFIG.standardMonthDays,
    forecastSource: 'DEFAULT' as const,
    demandOverrides: [],
    override: { warningDays: 15, overstockDays: 75 },
    wipIssueHistory: [],
    blocks: [],
    transit: [],
    purchaseOrders: [],
    deliveryPlans: [],
    plannedTransfers,
  });
  const to = (direction: 'OUT' | 'IN', qtyKg: number, plannedShipDate: string, transferNumber: string) => ({
    transferNumber,
    direction,
    plannedShipDate,
    qtyKg,
    leadDays: 2,
    otherFactoryCode: direction === 'OUT' ? 'HG' : 'DN',
  });
  beforeAll(() => {
    repoPairs.push(
      pair('DN', 5000, [to('OUT', 200, '2026-10-04', 'TO-A'), to('OUT', 800, '2026-10-07', 'TO-B')]),
      pair('HG', 500, [to('IN', 200, '2026-10-04', 'TO-A'), to('IN', 800, '2026-10-07', 'TO-B')]),
    );
    app.get(ReadCacheRegistry).invalidateAll();
  });
  afterAll(() => {
    repoPairs.splice(-2, 2);
    app.get(ReadCacheRegistry).invalidateAll();
  });

  const rows = async (who: Who, query = '') => {
    const res = await http().get(`/api/v1/position?search=TOCHO${query}`).set(bearer(tok[who])).expect(200);
    return res.body.data as (Row & { pendingTransfer: unknown; inTransitKg: number })[];
  };
  const detail = (who: Who, factory: 'DN' | 'HG', query = '') =>
    http().get(`/api/v1/position/detail?factoryId=${FAKE_FACTORY_IDS[factory]}&materialId=${MATERIAL}${query}`).set(bearer(tok[who]));

  it('AC-POS-01.94, AC-POS-01.96: bảng trả chờ xuất của D, chờ về của X; DOI và đi đường giữ nguyên, "sau xuất" 40,0 chỉ ở D', async () => {
    const list = await rows('admin');
    const d = list.find((r) => r.factoryCode === 'DN')!;
    const x = list.find((r) => r.factoryCode === 'HG')!;
    expect(d).toMatchObject({ doi: 50, inTransitKg: 0, level: 'BALANCED' });
    expect(d.pendingTransfer).toEqual({ outKg: 1000, outCount: 2, inKg: 0, inCount: 0, afterShip: { remainingKg: 4000, doi: 40, level: 'BALANCED' } });
    expect(x).toMatchObject({ doi: 5, inTransitKg: 0 });
    expect(x.pendingTransfer).toEqual({ outKg: 0, outCount: 0, inKg: 1000, inCount: 2, afterShip: null });
  });

  it('AC-POS-01.99: ngày chốt cũ: chờ xuất, chờ về, "sau xuất" trống ở bảng và chi tiết', async () => {
    const list = await rows('admin', '&snapshotDate=2026-10-04');
    expect(list.map((r) => r.pendingTransfer)).toEqual([null, null]);
    const res = await detail('admin', 'DN', '&snapshotDate=2026-10-04').expect(200);
    expect(res.body.data.position.pendingTransfer).toBeNull();
    expect(res.body.data.lines.pendingTransfers).toEqual([]);
  });

  it('AC-POS-01.100, AC-POS-01.101: chi tiết liệt kê TO, mã kho bên kia, ngày xuất hoặc ngày về, cờ quá ngày', async () => {
    const d = await detail('admin', 'DN').expect(200);
    expect(d.body.data.lines.pendingTransfers).toEqual([
      { transferNumber: 'TO-A', direction: 'OUT', otherFactoryCode: 'HG', qtyKg: 200, date: '2026-10-04', overdue: true },
      { transferNumber: 'TO-B', direction: 'OUT', otherFactoryCode: 'HG', qtyKg: 800, date: '2026-10-07', overdue: false },
    ]);
    const x = await detail('admin', 'HG').expect(200);
    expect(x.body.data.lines.pendingTransfers.map((t: { otherFactoryCode: string; date: string }) => [t.otherFactoryCode, t.date])).toEqual([
      ['DN', '2026-10-06'],
      ['DN', '2026-10-09'],
    ]);
  });

  it('AC-POS-01.103: người ASSIGNED chỉ có HG thấy chờ về của mình và mã DN, không thấy số của DN; chi tiết DN → 403', async () => {
    const list = await rows('factory');
    expect(list.map((r) => r.factoryCode)).toEqual(['HG']);
    expect(list[0].pendingTransfer).toEqual({ outKg: 0, outCount: 0, inKg: 1000, inCount: 2, afterShip: null });
    const own = await detail('factory', 'HG').expect(200);
    expect(own.body.data.lines.pendingTransfers[0].otherFactoryCode).toBe('DN');
    expect(JSON.stringify(own.body.data)).not.toContain('remainingKg":4000');
    await detail('factory', 'DN').expect(403);
  });
});
