// E2E module Tồn bị khóa (F06: US-LOC-02, phần khóa của US-VIE-03) qua HTTP thật: Controller, DTO, Guard toàn cục
// (block.view / block.create / block.release), Service, domain/blockRules, JWT, Exception Filter thật. Repository lệnh khóa là bản giả
// mô phỏng usp_Block_* (BR-28a dùng exceedsStock làm đáp án); repository vị thế bọc bản giả để khóa / mở khóa đổi khả dụng, DOI, mức
// qua calculatePosition thật. Không cần CSDL; SP kiểm ở tests/db/blocks.db.test.ts và tests/unit/blockSqlContract.test.ts.
import { apiSpec } from '../support/apiDocs.js';
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp } from '../../src/app.setup.js';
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
import { BLOCK_CONTROLLERS, BLOCK_SERVICES } from '../../src/modules/blocks/blocks.module.js';
import { BLOCK_REPOSITORY } from '../../src/modules/blocks/ports.js';
import { POSITION_REPOSITORY } from '../../src/modules/position/ports.js';
import { POSITION_CONTROLLERS, POSITION_SERVICES } from '../../src/modules/position/position.module.js';
import { FACTORY_REPOSITORY } from '../../src/modules/master-data/ports.js';
import { FakeAuthUserRepository, fakeUser, FakeClock, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeBlockRepository, OverlayPositionRepository, type FakeBlockPair } from '../support/blockFakes.js';
import { FAKE_C, FAKE_FACTORY_IDS, fixturePairs, FakePositionRepository } from '../support/positionFakes.js';
import { fakeFactories, FakeFactoryRepository } from '../support/userAdminFakes.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-blk-abcdef';
const PASSWORD = 'block-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = { admin: 'blk.admin', planner: 'blk.planner', factory: 'blk.factory', viewer: 'blk.viewer' };

let app: INestApplication;
let blocks: FakeBlockRepository;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

const pairOf = (factoryCode: string, materialCode: string) => {
  const p = fixturePairs().find((x) => x.factoryCode === factoryCode && x.materialCode === materialCode)!;
  return { factoryId: p.factoryId, materialId: p.materialId, sohKg: p.sohKg };
};
/** HG (nhà máy của tài khoản FACTORY) SOH 8.170 kg, mức BALANCED trước khi khóa. */
const HG = pairOf('HG', '3302060');
/** BD2 SOH 14.131 kg: cặp dùng cho đáp án BR-28a. */
const BD2 = pairOf('BD2', '3900701');
/** DN không có dòng On Hand (sohKg = null): chưa có số tồn. */
const DN_NO_SOH = pairOf('DN', '2300138');
/** BD (nhà máy khác của tài khoản FACTORY). */
const BD = pairOf('BD', '3400701');

type PositionRow = { factoryCode: string; materialCode: string; sohKg: number; blockedKg: number; availableKg: number; doi: number | null; level: string; dataWarnings: string[] };
async function positionOf(who: Who, factoryCode: string, materialCode: string, snapshotDate = FAKE_C): Promise<PositionRow> {
  const res = await http().get(`/api/v1/position?pageSize=all&snapshotDate=${snapshotDate}`).set(bearer(tok[who])).expect(200);
  return (res.body.data as PositionRow[]).find((r) => r.factoryCode === factoryCode && r.materialCode === materialCode)!;
}

const body = (pair: { factoryId: number; materialId: number }, blockedKg: number, extra: Record<string, unknown> = {}) => ({
  factoryId: pair.factoryId,
  materialId: pair.materialId,
  blockedKg,
  reason: 'Chờ kết quả kiểm nghiệm',
  startDate: FAKE_C,
  ...extra,
});

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    // Tài khoản FACTORY được gán nhà máy HG.
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [FAKE_FACTORY_IDS.HG]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  const assigned = (userId: number) => auth.users.get(userId)?.user.factoryIds ?? [];

  const allPairs: FakeBlockPair[] = fixturePairs().map((p) => ({
    factoryId: p.factoryId,
    factoryCode: p.factoryCode,
    materialId: p.materialId,
    materialCode: p.materialCode,
    materialName: p.materialName,
    sohKg: p.sohKg,
  }));
  blocks = new FakeBlockRepository(allPairs, FAKE_C, assigned);
  const pairFor = (code: string, material: string) => allPairs.find((p) => p.factoryCode === code && p.materialCode === material)!;
  // Dữ liệu có sẵn: BD2 đã khóa 6.600 + 3.300 kg (như lỗi 66 + 33 tấn đã gặp, thu nhỏ), một lệnh đã mở của HG, một lệnh đang khóa của BD.
  blocks.seed(pairFor('BD2', '3900701'), 6_600, '2026-10-01');
  blocks.seed(pairFor('BD2', '3900701'), 3_300, '2026-10-02');
  blocks.seed(pairFor('HG', '3302060'), 500, '2026-09-20', '2026-09-25', 'Đã kiểm xong');
  blocks.seed(pairFor('BD', '3400701'), 400, '2026-10-03', null, 'Mẫu nghi ngờ');

  const positions = new OverlayPositionRepository(new FakePositionRepository(undefined, undefined, assigned), blocks);

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...BLOCK_CONTROLLERS, ...POSITION_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: FACTORY_REPOSITORY, useValue: new FakeFactoryRepository(fakeFactories(6), assigned) },
      { provide: BLOCK_REPOSITORY, useValue: blocks },
      { provide: POSITION_REPOSITORY, useValue: positions },
      { provide: AppClock, useValue: new FakeClock(Date.parse(`${FAKE_C}T03:00:00Z`)) },
      { provide: AUDIT_WRITER, useValue: new RecordingAuditWriter() },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...AUTH_SERVICES,
      ...BLOCK_SERVICES,
      ...POSITION_SERVICES,
    ],
  })
  class BlockTestModule {}

  app = configureApp(await NestFactory.create(BlockTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

describe('đăng nhập và quyền', () => {
  it('AC-LOC-02.5: không token → 401 cho danh sách, khóa, mở khóa', async () => {
    await http().get('/api/v1/blocks').expect(401);
    await http().post('/api/v1/blocks').send(body(HG, 100)).expect(401);
    await http().post('/api/v1/blocks/1/release').send({ endDate: FAKE_C }).expect(401);
  });

  it('AC-VIE-03.2: VIEWER khóa hoặc mở khóa → 403, không tạo lệnh nào', async () => {
    const before = blocks.blocks.length;
    const create = await http().post('/api/v1/blocks').set(bearer(tok.viewer)).send(body(HG, 100)).expect(403);
    expect(create.body.error.code).toBe('FORBIDDEN');
    await http().post('/api/v1/blocks/4/release').set(bearer(tok.viewer)).send({ endDate: FAKE_C }).expect(403);
    expect(blocks.blocks).toHaveLength(before);
    expect(blocks.blocks.find((b) => b.blockId === 4)!.endDate).toBeNull();
  });

  it('AC-LOC-02.5: VIEWER không có block.create, block.release → 403, nhưng xem được danh sách (ADMIN có đủ quyền từ BR-58)', async () => {
    await http().post('/api/v1/blocks').set(bearer(tok.viewer)).send(body(HG, 100)).expect(403);
    await http().post('/api/v1/blocks/4/release').set(bearer(tok.viewer)).send({ endDate: FAKE_C }).expect(403);
    await http().get('/api/v1/blocks').set(bearer(tok.viewer)).expect(200);
  });
});

describe('GET /blocks (US-LOC-02, US-VIE-03)', () => {
  it('AC-VIE-03.1: VIEWER thấy lệnh của mọi nhà máy, có trạng thái suy ra từ EndDate và meta', async () => {
    const res = await http().get('/api/v1/blocks?pageSize=all').set(bearer(tok.viewer)).expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 4, totalPages: 1 });
    const rows = res.body.data as { factoryCode: string; status: string; endDate: string | null; blockedKg: number }[];
    expect(new Set(rows.map((r) => r.factoryCode))).toEqual(new Set(['BD2', 'HG', 'BD']));
    expect(rows.find((r) => r.factoryCode === 'HG')).toMatchObject({ status: 'RELEASED', endDate: '2026-09-25', blockedKg: 500 });
    expect(rows.find((r) => r.blockedKg === 400)).toMatchObject({ status: 'ACTIVE', endDate: null });
  });

  it('AC-LOC-02.5: FACTORY (HG) chỉ thấy lệnh của HG; lọc nhà máy khác → 403', async () => {
    const res = await http().get('/api/v1/blocks?pageSize=all').set(bearer(tok.factory)).expect(200);
    expect((res.body.data as { factoryCode: string }[]).map((r) => r.factoryCode)).toEqual(['HG']);
    expect(res.body.meta.totalItems).toBe(1);
    const other = await http().get(`/api/v1/blocks?factoryId=${BD.factoryId}`).set(bearer(tok.factory)).expect(403);
    expect(other.body.error.code).toBe('FORBIDDEN');
  });

  it('lọc trạng thái, tìm mã NL và lý do, sắp xếp, phân trang', async () => {
    const active = await http().get('/api/v1/blocks?status=ACTIVE&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect((active.body.data as { status: string }[]).every((r) => r.status === 'ACTIVE')).toBe(true);
    const released = await http().get('/api/v1/blocks?status=RELEASED&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect(released.body.data).toHaveLength(1);

    const byReason = await http().get('/api/v1/blocks?search=nghi%20ng%E1%BB%9D&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect((byReason.body.data as { reason: string }[]).map((r) => r.reason)).toEqual(['Mẫu nghi ngờ']);
    const byCode = await http().get('/api/v1/blocks?search=3900701&pageSize=all').set(bearer(tok.planner)).expect(200);
    expect(byCode.body.data).toHaveLength(2);

    const sorted = await http().get('/api/v1/blocks?sort=blockedKg&order=desc&pageSize=10').set(bearer(tok.planner)).expect(200);
    expect((sorted.body.data as { blockedKg: number }[]).map((r) => r.blockedKg)).toEqual([6600, 3300, 500, 400]);
    const page2 = await http().get('/api/v1/blocks?sort=blockedKg&order=desc&pageSize=10&page=2').set(bearer(tok.planner)).expect(200);
    expect(page2.body.data).toEqual([]);
    const small = await http().get('/api/v1/blocks?sort=blockedKg&order=asc&pageSize=50').set(bearer(tok.planner)).expect(200);
    expect(small.body.meta).toEqual({ page: 1, pageSize: 50, totalItems: 4, totalPages: 1 });
  });

  it.each(['pageSize=7', 'sort=mo-ta', 'status=XONG', 'factoryId=abc', 'order=len'])('tham số sai → 400: %s', async (q) => {
    const res = await http().get(`/api/v1/blocks?${q}`).set(bearer(tok.planner)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /blocks/summary — thẻ tóm tắt (AC-LOC-02.9, .10)', () => {
  it('AC-LOC-02.9: PLANNER thấy 3 lệnh đang khóa (6.600 + 3.300 + 400 = 10.300 kg) và 1 lệnh đã mở, đáp án tính tay', async () => {
    const res = await http().get('/api/v1/blocks/summary').set(bearer(tok.planner)).expect(200);
    expect(res.body.data).toEqual({ activeCount: 3, activeKg: 10_300, releasedCount: 1 });
  });

  it('AC-LOC-02.9: theo bộ lọc nhà máy và tìm kiếm; không nhận trạng thái hay phân trang', async () => {
    const hg = await http().get(`/api/v1/blocks/summary?factoryId=${HG.factoryId}`).set(bearer(tok.planner)).expect(200);
    expect(hg.body.data).toEqual({ activeCount: 0, activeKg: 0, releasedCount: 1 });
    const byReason = await http().get('/api/v1/blocks/summary?search=nghi%20ng%E1%BB%9D').set(bearer(tok.planner)).expect(200);
    expect(byReason.body.data.activeCount + byReason.body.data.releasedCount).toBe(1);
    const status = await http().get('/api/v1/blocks/summary?status=ACTIVE').set(bearer(tok.planner)).expect(400);
    expect(status.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('AC-LOC-02.10: FACTORY (HG) chỉ đếm nhà máy được gán; nhà máy khác → 403; VIEWER xem được; không token → 401', async () => {
    const own = await http().get('/api/v1/blocks/summary').set(bearer(tok.factory)).expect(200);
    expect(own.body.data).toEqual({ activeCount: 0, activeKg: 0, releasedCount: 1 });
    await http().get(`/api/v1/blocks/summary?factoryId=${BD.factoryId}`).set(bearer(tok.factory)).expect(403);
    const viewer = await http().get('/api/v1/blocks/summary').set(bearer(tok.viewer)).expect(200);
    expect(viewer.body.data).toEqual({ activeCount: 3, activeKg: 10_300, releasedCount: 1 });
    await http().get('/api/v1/blocks/summary').expect(401);
  });
});

describe('POST /blocks — khóa hàng (AC-LOC-02.1, .3, .5)', () => {
  it('AC-LOC-02.5: FACTORY khóa nhà máy ngoài phạm vi → 403, không tạo lệnh', async () => {
    const before = blocks.createCalls;
    const res = await http().post('/api/v1/blocks').set(bearer(tok.factory)).send(body(BD, 10)).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(blocks.createCalls).toBe(before);
  });

  it('AC-LOC-02.3: dữ liệu sai → 400 theo trường (số kg ≤ 0, lẻ, chuỗi; thiếu ngày; trường lạ), không gọi SP', async () => {
    const before = blocks.createCalls;
    for (const blockedKg of [0, -5, 1.5, '1000']) {
      const res = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(HG, blockedKg as number)).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    const noDate = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send({ ...body(HG, 100), startDate: undefined }).expect(400);
    expect(noDate.body.error.details.map((d: { field: string }) => d.field)).toContain('startDate');
    await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(HG, 100, { status: 'ACTIVE' })).expect(400);
    await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(HG, 100, { reason: 'x'.repeat(251) })).expect(400);
    expect(blocks.createCalls).toBe(before);
  });

  it('AC-LOC-02.3: tổng đang khóa 6.600 + 3.300 trên SOH 14.131, khóa thêm 5.000 → 400 kèm tối đa 4.231 kg, không tạo lệnh', async () => {
    const before = blocks.blocks.length;
    const res = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(BD2, 5_000)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toContain('4231');
    expect(blocks.blocks).toHaveLength(before);
    // Đúng phần còn lại thì khóa được; thêm 1 kg nữa là vượt.
    await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(BD2, 4_231)).expect(201);
    const again = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(BD2, 1)).expect(400);
    expect(again.body.error.message).toContain(' 0 kg');
  });

  it('AC-LOC-02.3: cặp chưa có số tồn → 400, không khóa', async () => {
    const before = blocks.blocks.length;
    const res = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(DN_NO_SOH, 100)).expect(400);
    expect(res.body.error.message).toContain('Chưa có số tồn');
    expect(blocks.blocks).toHaveLength(before);
  });

  it('AC-LOC-02.1: PLANNER khóa 2.000 kg trên SOH 8.170 → 201; khả dụng giảm 2.000, DOI và mức tính lại ở bảng vị thế; có nhật ký cũ/mới (BR-53)', async () => {
    const before = await positionOf('planner', 'HG', '3302060');
    expect(before).toMatchObject({ sohKg: 8170, blockedKg: 0, availableKg: 8170, level: 'BALANCED' });

    const res = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(HG, 2_000)).expect(201);
    expect(res.body.data).toMatchObject({ factoryCode: 'HG', blockedKg: 2000, status: 'ACTIVE', endDate: null, reason: 'Chờ kết quả kiểm nghiệm', createdByName: USERNAME.planner });

    const after = await positionOf('planner', 'HG', '3302060');
    expect(after).toMatchObject({ sohKg: 8170, blockedKg: 2000, availableKg: 6170 });
    expect(after.doi!).toBeLessThan(before.doi!);
    expect(after.level).toBe('WARNING');

    const entry = blocks.audit.find((a) => a.action === 'block.create' && a.entityKey === String(res.body.data.blockId))!;
    expect(entry.result).toBe('SUCCESS');
    expect(JSON.parse(entry.detail!)).toEqual({
      old: null,
      new: { factoryId: HG.factoryId, materialId: HG.materialId, blockedQtyKg: 2000, reason: 'Chờ kết quả kiểm nghiệm', startDate: FAKE_C, endDate: null },
    });
  });

  it('AC-LOC-02.1: FACTORY khóa nhà máy mình (HG) được; lệnh hiện ở danh sách của FACTORY', async () => {
    const res = await http().post('/api/v1/blocks').set(bearer(tok.factory)).send(body(HG, 100, { reason: null })).expect(201);
    expect(res.body.data).toMatchObject({ factoryCode: 'HG', blockedKg: 100, reason: null, createdByName: USERNAME.factory });
    const list = await http().get('/api/v1/blocks?status=ACTIVE&pageSize=all').set(bearer(tok.factory)).expect(200);
    expect((list.body.data as { blockId: number }[]).some((b) => b.blockId === res.body.data.blockId)).toBe(true);
  });
});

describe('POST /blocks/:id/release — mở khóa (AC-LOC-02.2, .4)', () => {
  const create = async (blockedKg: number, startDate = FAKE_C) => {
    const res = await http().post('/api/v1/blocks').set(bearer(tok.planner)).send(body(BD, blockedKg, { startDate })).expect(201);
    return res.body.data as { blockId: number };
  };

  it('AC-LOC-02.2: mở khóa với ngày kết thúc = ngày chốt → tại ngày chốt hết hiệu lực (khả dụng hoàn lại), ngày trước đó vẫn còn khóa; có người mở và thời điểm', async () => {
    const start = '2026-10-01';
    const before = await positionOf('planner', 'BD', '3400701');
    const { blockId } = await create(300, start);
    const blocked = await positionOf('planner', 'BD', '3400701');
    expect(blocked.availableKg).toBe(before.availableKg - 300);

    const res = await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send({ endDate: FAKE_C, note: 'Kiểm định đạt' }).expect(200);
    expect(res.body.data).toMatchObject({ blockId, status: 'RELEASED', endDate: FAKE_C, releasedByName: USERNAME.planner });
    expect(res.body.data.releasedAt).toEqual(expect.any(String));

    expect((await positionOf('planner', 'BD', '3400701', FAKE_C)).availableKg).toBe(before.availableKg);
    // Ngày chốt liền trước (04/10) lệnh vẫn hiệu lực: EndDate > C−1 (BR-04).
    expect((await positionOf('planner', 'BD', '3400701', '2026-10-04')).blockedKg).toBe(300 + 400);

    const entry = blocks.audit.find((a) => a.action === 'block.release' && a.entityKey === String(blockId))!;
    const detail = JSON.parse(entry.detail!);
    expect(detail.old).toMatchObject({ blockedQtyKg: 300, endDate: null });
    expect(detail.new).toMatchObject({ blockedQtyKg: 300, endDate: FAKE_C, releaseNote: 'Kiểm định đạt' });
  });

  it('AC-LOC-02.2: ngày kết thúc bằng ngày bắt đầu được phép; trước ngày bắt đầu → 400, lệnh vẫn đang khóa', async () => {
    const { blockId } = await create(50, FAKE_C);
    const bad = await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send({ endDate: '2026-10-04' }).expect(400);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    expect(blocks.blocks.find((b) => b.blockId === blockId)!.endDate).toBeNull();
    await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send({ endDate: FAKE_C }).expect(200);
  });

  it('AC-LOC-02.2: thiếu hoặc sai ngày kết thúc → 400 (AC-06.04); trường lạ → 400', async () => {
    const { blockId } = await create(20);
    for (const payload of [{}, { endDate: '' }, { endDate: '2026-13-40' }, { endDate: 20261005 }, { endDate: FAKE_C, force: true }]) {
      const res = await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send(payload).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }
    expect(blocks.blocks.find((b) => b.blockId === blockId)!.endDate).toBeNull();
  });

  it('AC-LOC-02.4: mở khóa lệnh đã mở → 409 (kể cả khi ngày sai: báo đã mở trước); lệnh không có → 404', async () => {
    const { blockId } = await create(10);
    await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send({ endDate: FAKE_C }).expect(200);
    const second = await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send({ endDate: FAKE_C }).expect(409);
    expect(second.body.error.code).toBe('CONFLICT');
    await http().post(`/api/v1/blocks/${blockId}/release`).set(bearer(tok.planner)).send({ endDate: '2020-01-01' }).expect(409);
    const missing = await http().post('/api/v1/blocks/999999/release').set(bearer(tok.planner)).send({ endDate: FAKE_C }).expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');
    await http().post('/api/v1/blocks/abc/release').set(bearer(tok.planner)).send({ endDate: FAKE_C }).expect(400);
  });

  it('AC-LOC-02.5: FACTORY (HG) mở khóa lệnh của nhà máy khác → 403, lệnh vẫn đang khóa; lệnh của HG thì mở được', async () => {
    const mine = (await http().post('/api/v1/blocks').set(bearer(tok.factory)).send(body(HG, 30)).expect(201)).body.data as { blockId: number };
    const otherId = blocks.blocks.find((b) => b.factoryCode === 'BD2' && b.endDate === null)!.blockId;
    const res = await http().post(`/api/v1/blocks/${otherId}/release`).set(bearer(tok.factory)).send({ endDate: FAKE_C }).expect(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(blocks.blocks.find((b) => b.blockId === otherId)!.endDate).toBeNull();
    await http().post(`/api/v1/blocks/${mine.blockId}/release`).set(bearer(tok.factory)).send({ endDate: FAKE_C }).expect(200);
  });
});

describe('AppModule thật (không có CSDL): route và Swagger của bước 8', () => {
  let real: INestApplication;
  beforeAll(async () => {
    real = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await real.init();
  });
  afterAll(async () => {
    await real?.close();
  });

  it('route đã gắn Guard: không token → 401', async () => {
    await request(real.getHttpServer()).get('/api/v1/blocks').expect(401);
    await request(real.getHttpServer()).post('/api/v1/blocks').send({}).expect(401);
    await request(real.getHttpServer()).post('/api/v1/blocks/1/release').send({}).expect(401);
  });

  it('Swagger có đủ GET /blocks, POST /blocks, POST /blocks/{id}/release kèm mã lỗi, khai Bearer', async () => {
    const spec = apiSpec(real) as {
      paths: Record<string, Record<string, { security?: unknown[]; responses: Record<string, unknown> }>>;
    };
    expect(Object.keys(spec.paths['/api/v1/blocks'])).toEqual(expect.arrayContaining(['get', 'post']));
    expect(Object.keys(spec.paths['/api/v1/blocks/{id}/release'])).toEqual(['post']);
    expect(spec.paths['/api/v1/blocks'].get.security).toEqual([{ bearer: [] }]);
    expect(Object.keys(spec.paths['/api/v1/blocks'].post.responses)).toEqual(expect.arrayContaining(['201', '400', '401', '403']));
    expect(Object.keys(spec.paths['/api/v1/blocks/{id}/release'].post.responses)).toEqual(expect.arrayContaining(['200', '400', '403', '404', '409']));
  });
});
