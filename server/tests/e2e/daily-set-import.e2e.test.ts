// E2E API F03b (bước 5): bộ 5 file ngày chốt, Forecast, lịch sử nạp — qua HTTP thật: Controller, multer, Guard toàn cục,
// ValidationPipe, Service, bộ đọc Excel, JWT, Exception Filter THẬT; Repository, đơn vị giao dịch, kho file là bản giả.
// Không cần CSDL (SP kiểm ở tests/db/importDailySet.db.test.ts). File gửi lên là workbook ẢO dựng trong code (BR-30).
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
import { IMPORT_CONTROLLERS, IMPORT_SERVICES } from '../../src/modules/import/import.module.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FORECAST_FILE_NAME, forecastRows, SET_FILE_NAMES, toXlsx, validSetFiles } from '../support/dailySetWorkbooks.js';
import { erpFilesFromSet, FakeErp, folderFilesFromSet, sha256Hex } from '../support/erpFakes.js';
import { batchRow } from '../support/importDailySetFakes.js';
import { createImportFakes, importProviders } from '../support/importTestProviders.js';

const SECRET = 'khoa-e2e-chi-dung-trong-test-0123456789-abcdef';
const PASSWORD = 'import-pass-1';
const ID = { admin: 1, planner: 3, factory: 4, viewer: 5, assignedImporter: 8 } as const;
type Who = keyof typeof ID;
const USERNAME: Record<Who, string> = {
  admin: 'thu.admin',
  planner: 'thu.planner',
  factory: 'thu.factory',
  viewer: 'thu.viewer',
  assignedImporter: 'thu.nhapnm',
};
const SET_PREVIEW = '/api/v1/imports/daily-set/preview';
const SET_COMMIT = '/api/v1/imports/daily-set';
const FC_PREVIEW = '/api/v1/imports/forecast/preview';
const FC_COMMIT = '/api/v1/imports/forecast';
const HISTORY = '/api/v1/imports';

let app: INestApplication;
const fakes = createImportFakes();
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });

/** Gửi bộ file qua multipart (trường "files"), kèm các trường văn bản. */
function postSet(url: string, who: Who, files = validSetFiles(), fields: Record<string, string> = {}) {
  let req = http().post(url).set(bearer(who));
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  for (const f of files) req = req.attach('files', Buffer.from(f.content), f.fileName);
  return req;
}
function postForecast(url: string, who: Who, rows = forecastRows(), fields: Record<string, string> = {}, name = FORECAST_FILE_NAME) {
  let req = http().post(url).set(bearer(who));
  for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
  return req.attach('file', toXlsx(rows), name);
}

beforeAll(async () => {
  for (const k of ['DB_HOST', 'DB_USER', 'DB_PASSWORD', 'DB_NAME', 'JWT_EXPIRES_IN', 'NODE_ENV']) delete process.env[k];
  process.env.JWT_SECRET = SECRET;
  const hash = await new BcryptPasswordHasher().hash(PASSWORD);
  const auth = new FakeAuthUserRepository([
    fakeUser(ID.admin, USERNAME.admin, 'ADMIN', hash),
    fakeUser(ID.planner, USERNAME.planner, 'PLANNER', hash),
    fakeUser(ID.factory, USERNAME.factory, 'FACTORY', hash, [2]),
    fakeUser(ID.viewer, USERNAME.viewer, 'VIEWER', hash),
  ]);
  // Vai trò tự tạo phạm vi ASSIGNED được tick import.run (phân quyền động): vẫn bị chặn vì cần phạm vi ALL (F7).
  const base = fakeUser(ID.assignedImporter, USERNAME.assignedImporter, 'FACTORY', hash, [2]);
  auth.users.set(ID.assignedImporter, { ...base, user: { ...base.user, role: 'NHAP_NM', roleName: 'Nạp tại NM', permissions: ['import.view', 'import.run'] } });
  audit = new RecordingAuditWriter();

  @Module({
    imports: [AppConfigModule, CommonModule, DatabaseModule],
    controllers: [AuthController, ...IMPORT_CONTROLLERS],
    providers: [
      { provide: AUTH_USER_REPOSITORY, useValue: auth },
      { provide: AUDIT_WRITER, useValue: audit },
      { provide: PASSWORD_HASHER, useClass: BcryptPasswordHasher },
      { provide: TOKEN_SERVICE, useClass: JwtTokenService },
      { provide: TOKEN_REVOCATION_STORE, useClass: InMemoryTokenRevocationStore },
      { provide: LOGIN_ATTEMPT_STORE, useClass: InMemoryLoginAttemptStore },
      { provide: REFRESH_TOKEN_REPOSITORY, useClass: FakeRefreshTokenRepository },
      ...importProviders(fakes),
      ...AUTH_SERVICES,
      ...IMPORT_SERVICES,
    ],
  })
  class ImportTestModule {}

  app = configureApp(await NestFactory.create(ImportTestModule, { logger: false }));
  await app.init();
  for (const who of Object.keys(ID) as Who[]) {
    const res = await http().post('/api/v1/auth/login').send({ username: USERNAME[who], password: PASSWORD }).expect(200);
    tok[who] = res.body.data.accessToken as string;
  }
});

afterAll(async () => {
  await app?.close();
});

beforeEach(() => {
  // Mỗi ca bắt đầu từ trạng thái sạch của các fake (không xóa token).
  fakes.uow.committed.length = 0;
  fakes.uow.rolledBack = 0;
  fakes.uow.runs = 0;
  fakes.uow.failAt = null;
  fakes.uow.nextBatchId = 500;
  fakes.uow.previous = {
    previousDate: '2026-10-04',
    rows: [{ factoryId: 1, materialId: 11, qty: { begin: 80, receive: 5, wipIssue: 0, transferIn: 0, transferOut: 0, adjust: 0, closed: 85 } }],
  };
  fakes.uow.receiptsBetween = [{ factoryId: 1, materialId: 11, qtyKg: 25 }];
  fakes.lookup.latest = {};
  fakes.storage.saved.clear();
  fakes.storage.finalized.clear();
  audit.entries.length = 0;
});

describe('AC-SUP-08.3 và quyền: đăng nhập, import.run, import.view, phạm vi', () => {
  it('không token → 401 ở mọi route F03b', async () => {
    for (const url of [SET_PREVIEW, SET_COMMIT, FC_PREVIEW, FC_COMMIT]) await http().post(url).expect(401);
    for (const url of [HISTORY, `${HISTORY}/1`]) await http().get(url).expect(401);
  });

  it('thiếu import.run (FACTORY, VIEWER; ADMIN có đủ quyền từ BR-58) → 403 ở 4 route ghi, không ghi gì', async () => {
    for (const who of ['factory', 'viewer'] as Who[]) {
      for (const url of [SET_PREVIEW, SET_COMMIT]) expect((await postSet(url, who).expect(403)).body.error.code).toBe('FORBIDDEN');
      for (const url of [FC_PREVIEW, FC_COMMIT]) expect((await postForecast(url, who).expect(403)).body.error.code).toBe('FORBIDDEN');
    }
    expect(fakes.uow.runs).toBe(0);
    expect(fakes.storage.saved.size).toBe(0);
  });

  it('F7: vai trò phạm vi ASSIGNED có import.run → 403 kèm lý do phạm vi, ở cả bộ 5 file và Forecast', async () => {
    for (const url of [SET_PREVIEW, SET_COMMIT]) {
      expect((await postSet(url, 'assignedImporter').expect(403)).body.error.message).toBe('Nạp bộ file ngày chốt cần vai trò có phạm vi tất cả nhà máy');
    }
    for (const url of [FC_PREVIEW, FC_COMMIT]) {
      expect((await postForecast(url, 'assignedImporter').expect(403)).body.error.message).toBe('Nạp Forecast cần vai trò có phạm vi tất cả nhà máy');
    }
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-08.3: thiếu import.view (FACTORY, VIEWER) → 403 ở lịch sử nạp và chi tiết', async () => {
    for (const who of ['factory', 'viewer'] as Who[]) {
      for (const url of [HISTORY, `${HISTORY}/1`]) expect((await http().get(url).set(bearer(who)).expect(403)).body.error.code).toBe('FORBIDDEN');
    }
  });
});

describe('Bộ 5 file: xem trước', () => {
  it('AC-SUP-04.1: bộ hợp lệ → 200, canCommit, ngày chốt C = D−1, không ghi gì', async () => {
    const res = await postSet(SET_PREVIEW, 'planner').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ snapshotDate: '2026-10-05', canCommit: true, backfill: null, setErrors: [] });
    expect(res.body.data.files.map((f: { batchType: string }) => f.batchType)).toEqual(['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER']);
    expect(res.body.data.files[0]).toMatchObject({ cutoffDate: '2026-10-06', totalRows: 5, validRows: 4, skippedRows: 1, canCommit: true });
    expect(JSON.stringify(res.body)).not.toMatch(/checksum|records/i); // không lộ dữ liệu nội bộ
    expect(fakes.uow.runs).toBe(0);
    expect(fakes.storage.saved.size).toBe(0);
  });

  it('AC-SUP-04.2: chỉ 4 file → canCommit false, nêu file thiếu (BR-17)', async () => {
    const res = await postSet(SET_PREVIEW, 'planner', validSetFiles().filter((f) => f.fileName !== SET_FILE_NAMES.poReceipt)).expect(200);
    expect(res.body.data.canCommit).toBe(false);
    expect(res.body.data.setErrors).toEqual([{ message: 'Thiếu file PO receipt' }]);
  });

  it('AC-SUP-04.3: ngày chốt cũ hơn ngày mới nhất → backfill kèm hai ngày', async () => {
    fakes.lookup.latest = { ONHAND: '2026-10-09' };
    const res = await postSet(SET_PREVIEW, 'planner').expect(200);
    expect(res.body.data.backfill).toEqual({ latestSnapshotDate: '2026-10-09', snapshotDate: '2026-10-05' });
  });

  it('không gửi file → 400; sai đuôi, đổi đuôi → 400 nêu tên file', async () => {
    expect((await http().post(SET_PREVIEW).set(bearer('planner')).field('x', '1').expect(400)).body.error.message).toBe('Chưa chọn file');
    const bad = [{ fileName: 'On Hand.csv', content: new Uint8Array(Buffer.from('a,b')) }];
    expect((await postSet(SET_PREVIEW, 'planner', bad).expect(400)).body.error.message).toBe('On Hand.csv: Chỉ nhận file .xlsx');
    const fake = [{ fileName: 'On Hand (Cut off 06h 061026).xlsx', content: new Uint8Array(Buffer.from('MZ\x90 chương trình')) }];
    expect((await postSet(SET_PREVIEW, 'planner', fake).expect(400)).body.error.message).toBe(
      'On Hand (Cut off 06h 061026).xlsx: Nội dung không phải file Excel .xlsx',
    );
  });
});

describe('Bộ 5 file: ghi', () => {
  it('AC-SUP-04.1: bộ hợp lệ → 201, 5 lần nạp trong MỘT transaction, file gốc đã lưu, nhật ký trong transaction', async () => {
    const res = await postSet(SET_COMMIT, 'planner').expect(201);
    expect(res.body.message).toBe('Đã nạp bộ 5 file ngày chốt 2026-10-05');
    expect(res.body.data.snapshotDate).toBe('2026-10-05');
    expect(res.body.data.batches.map((b: { batchType: string; batchId: number }) => [b.batchType, b.batchId])).toEqual([
      ['ONHAND', 500],
      ['MOVEMENT', 501],
      ['PO_PENDING', 502],
      ['POR', 503],
      ['TRANSFER', 504],
    ]);
    expect(res.body.data.quality.warnings).toBe(0);
    expect(res.body.data.newSuppliers).toBe(1);
    expect(fakes.uow.runs).toBe(1);
    // AC-SUP-12.1: lưu tạm rồi đổi tên <loại>/<BatchID>_<tên file> sau commit
    expect(fakes.storage.saved.size).toBe(0);
    expect([...fakes.storage.finalized.keys()]).toEqual([
      `ONHAND/500_${SET_FILE_NAMES.onHand}`,
      `MOVEMENT/501_${SET_FILE_NAMES.movement}`,
      `PO_PENDING/502_${SET_FILE_NAMES.poPending}`,
      `POR/503_${SET_FILE_NAMES.poReceipt}`,
      `TRANSFER/504_${SET_FILE_NAMES.transfer}`,
    ]);
    expect(fakes.uow.opsOf('writeAudit')[0].args).toMatchObject({ action: 'import.daily-set', userId: 3, ipAddress: expect.any(String) });
  });

  it('AC-SUP-04.2: chỉ 4 file → 400 nêu file thiếu, không ghi gì', async () => {
    const res = await postSet(SET_COMMIT, 'planner', validSetFiles().slice(0, 4)).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual([{ field: '(bộ file)', message: 'Thiếu file TransferOrderInquiry (TO)' }]);
    expect(fakes.uow.runs).toBe(0);
    expect(audit.entries.at(-1)).toMatchObject({ action: 'import.daily-set', result: 'FAILURE' });
  });

  it('BR-22: thiếu cột → 400 nêu file · sheet · tên cột thiếu', async () => {
    const files = validSetFiles({
      poReceipt: (wb) => {
        wb.POR[0] = wb.POR[0].filter((c) => c !== 'Code RM');
        return wb;
      },
    });
    const res = await postSet(SET_COMMIT, 'planner', files).expect(400);
    expect(res.body.error.details).toContainEqual({ field: `${SET_FILE_NAMES.poReceipt} · POR`, message: 'Thiếu cột bắt buộc: Code RM' });
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-04.3: nạp bù thiếu confirmBackfill → 409; gửi confirmBackfill=true → 201', async () => {
    fakes.lookup.latest = { ONHAND: '2026-10-09', MOVEMENT: '2026-10-09', PO_PENDING: '2026-10-09', POR: '2026-10-09', TRANSFER: '2026-10-09' };
    const no = await postSet(SET_COMMIT, 'planner').expect(409);
    expect(no.body.error.code).toBe('CONFLICT');
    expect(no.body.error.message).toContain('confirmBackfill = true');
    expect(fakes.uow.runs).toBe(0);
    expect(fakes.storage.saved.size).toBe(0);

    await postSet(SET_COMMIT, 'planner', validSetFiles(), { confirmBackfill: 'false' }).expect(409);
    const ok = await postSet(SET_COMMIT, 'planner', validSetFiles(), { confirmBackfill: 'true' }).expect(201);
    expect(ok.body.data.backfill).toBe(true);
  });

  it('confirmBackfill không phải true / false → 400', async () => {
    const res = await postSet(SET_COMMIT, 'planner', validSetFiles(), { confirmBackfill: 'co' }).expect(400);
    expect(res.body.error.details).toContainEqual({ field: 'confirmBackfill', message: 'confirmBackfill phải là true hoặc false' });
  });

  it('AC-SUP-04.1: SP lỗi giữa chừng → 500 không lộ chi tiết SQL, hoàn tác toàn bộ', async () => {
    fakes.uow.failAt = 'writeTransfer';
    const res = await postSet(SET_COMMIT, 'planner').expect(500);
    expect(res.body.success).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('writeTransfer');
    expect(fakes.uow.committed).toEqual([]);
    expect(fakes.uow.rolledBack).toBe(1);
  });

  it('SP THROW 50409 (xung đột) → 409 với thông báo của SP', async () => {
    fakes.uow.failAt = null;
    const orig = fakes.uow.run.bind(fakes.uow);
    fakes.uow.run = async () => {
      throw Object.assign(new Error('Đang có lần nạp khác'), { number: 50409 });
    };
    try {
      const res = await postSet(SET_COMMIT, 'planner').expect(409);
      expect(res.body.error.message).toContain('Đang có lần nạp khác');
    } finally {
      fakes.uow.run = orig;
    }
  });
});

describe('Forecast', () => {
  it('AC-SUP-03.1: xem trước 200: version = ngày lập, tuần 41, tháng nhu cầu mặc định = tháng chứa ngày lập', async () => {
    const res = await postForecast(FC_PREVIEW, 'planner').expect(200);
    expect(res.body.data).toMatchObject({ batchType: 'FORECAST', snapshotDate: '2026-10-09', periodMonth: '2026-10-01', week: 41, canCommit: true, validRows: 2 });
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-03.4: xem trước trả factories (nhà máy trong file, số dòng sẽ thay theo nhà máy theo version/tháng của file)', async () => {
    const saved = fakes.forecastVersions.versions;
    fakes.forecastVersions.versions = [{ ...saved[0], periodMonth: '2026-10-01', versionDate: '2026-10-09', factoryId: 2, pairCount: 9 }];
    try {
      const res = await postForecast(FC_PREVIEW, 'planner').expect(200);
      expect(res.body.data.factories).toEqual([
        { factoryId: 1, factoryCode: 'ZZF1', replacedRows: 0 },
        { factoryId: 2, factoryCode: 'ZZF2', replacedRows: 9 },
      ]);
    } finally {
      fakes.forecastVersions.versions = saved;
    }
  });

  it('AC-SUP-03.1: ghi → 201; periodMonth đổi được (2026-11); thay version đã nạp', async () => {
    fakes.uow.replaced = 2;
    try {
      const res = await postForecast(FC_COMMIT, 'planner', forecastRows(), { periodMonth: '2026-11' }).expect(201);
      expect(res.body.message).toBe('Đã nạp Forecast');
      expect(res.body.data).toMatchObject({ periodMonth: '2026-11-01', versionDate: '2026-10-09', week: 41, replacedRows: 2, insertedRows: 2 });
      expect(fakes.uow.opsOf('writeAudit')[0].args).toMatchObject({ action: 'import.forecast' });
    } finally {
      fakes.uow.replaced = 0;
    }
  });

  it('periodMonth sai định dạng → 400 (DTO)', async () => {
    const res = await postForecast(FC_COMMIT, 'planner', forecastRows(), { periodMonth: '2026-13' }).expect(400);
    expect(res.body.error.details).toContainEqual({ field: 'periodMonth', message: 'periodMonth phải có dạng YYYY-MM' });
  });

  it('AC-SUP-03.2: mã nhà máy, NL không có trong Master → xem trước nêu lỗi dòng; ghi → 400, không ghi', async () => {
    const rows = forecastRows({ materialCode: '9999999', factoryTitle: 'ZZX Nhà máy lạ' });
    const prev = await postForecast(FC_PREVIEW, 'planner', rows).expect(200);
    expect(prev.body.data.canCommit).toBe(false);
    expect(prev.body.data.errors.map((e: { message: string }) => e.message)).toEqual(
      expect.arrayContaining(['Mã nhà máy "ZZX" không có trong danh mục', 'Mã NL "9999999" không có trong danh mục']),
    );
    const res = await postForecast(FC_COMMIT, 'planner', rows).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(fakes.uow.runs).toBe(0);
  });

  it('không gửi file → 400; tên file không có tuần và ngày lập → xem trước báo lỗi tên file', async () => {
    await http().post(FC_COMMIT).set(bearer('planner')).field('periodMonth', '2026-11').expect(400);
    const res = await postForecast(FC_PREVIEW, 'planner', forecastRows(), {}, 'RM usage.xlsx').expect(200);
    expect(res.body.data.canCommit).toBe(false);
    expect(res.body.data.errors[0].sheet).toBe('(tên file)');
  });
});

describe('Lịch sử nạp', () => {
  beforeAll(() => {
    fakes.history.batches = Array.from({ length: 12 }, (_, i) => batchRow({ batchId: i + 1, issueCount: i % 2 }));
    fakes.history.issues.set(3, [
      { issueId: 31, ruleCode: 'MOV_BALANCE', severity: 'WARNING', factoryId: 1, factoryCode: 'ZZF1', materialId: 11, materialCode: 'ZZM001', materialName: 'NL thử A', detail: 'lệch 4 kg' },
    ]);
  });

  it('AC-SUP-08.1: ADMIN (chỉ có import.view) xem được; mặc định trang 20, mới nhất trước, meta phân trang', async () => {
    const res = await http().get(HISTORY).set(bearer('admin')).expect(200);
    expect(res.body.data).toHaveLength(12);
    expect(res.body.data[0]).toMatchObject({ batchType: 'ONHAND', importedByUsername: 'thu.planner', issueCount: 0 });
    expect(res.body.meta).toEqual({ page: 1, pageSize: 20, totalItems: 12, totalPages: 1 });
    expect(fakes.history.lastBatchFilter).toMatchObject({ sort: 'importedAt', order: 'desc', offset: 0, limit: 20 });
  });

  it('AC-SUP-08.1: phân trang 10, sắp xếp, lọc loại file, ngày chốt, người nạp, tìm', async () => {
    const res = await http()
      .get(HISTORY)
      .query({ page: 2, pageSize: 10, sort: 'snapshotDate', order: 'asc', batchType: 'ONHAND', snapshotFrom: '2026-10-01', snapshotTo: '2026-10-31', importedBy: 'thu.planner', search: 'On Hand' })
      .set(bearer('planner'))
      .expect(200);
    expect(res.body.data).toHaveLength(2);
    expect(res.body.meta).toEqual({ page: 2, pageSize: 10, totalItems: 12, totalPages: 2 });
    expect(fakes.history.lastBatchFilter).toEqual({
      search: 'On Hand',
      batchType: 'ONHAND',
      snapshotFrom: '2026-10-01',
      snapshotTo: '2026-10-31',
      importedBy: 'thu.planner',
      sort: 'snapshotDate',
      order: 'asc',
      offset: 10,
      limit: 10,
    });
    const all = await http().get(HISTORY).query({ pageSize: 'all' }).set(bearer('planner')).expect(200);
    expect(all.body.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 12, totalPages: 1 });
  });

  it('tham số sai → 400 (cột sắp xếp lạ, pageSize ngoài Tất cả/50/20/10, loại file lạ, ngày sai)', async () => {
    for (const q of [{ sort: 'password' }, { pageSize: '15' }, { batchType: 'XYZ' }, { snapshotFrom: '05/10/2026' }]) {
      expect((await http().get(HISTORY).query(q).set(bearer('planner')).expect(400)).body.error.code).toBe('VALIDATION_ERROR');
    }
  });

  it('AC-SUP-08.2: chi tiết một lần nạp kèm cảnh báo (phân trang, lọc mã quy tắc)', async () => {
    const res = await http().get(`${HISTORY}/3`).query({ ruleCode: 'MOV_BALANCE', pageSize: '10' }).set(bearer('admin')).expect(200);
    expect(res.body.data.batch).toMatchObject({ batchId: 3, fileName: 'On Hand (Cut off 06h 061026).xlsx' });
    expect(res.body.data.issues).toEqual([
      { issueId: 31, ruleCode: 'MOV_BALANCE', severity: 'WARNING', factoryId: 1, factoryCode: 'ZZF1', materialId: 11, materialCode: 'ZZM001', materialName: 'NL thử A', detail: 'lệch 4 kg' },
    ]);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 10, totalItems: 1, totalPages: 1 });
    expect(fakes.history.lastIssueFilter).toMatchObject({ ruleCode: 'MOV_BALANCE', limit: 10 });
  });

  it('AC-SUP-08.2: không có lần nạp → 404; số lần nạp không phải số → 400', async () => {
    expect((await http().get(`${HISTORY}/9999`).set(bearer('planner')).expect(404)).body.error.code).toBe('NOT_FOUND');
    await http().get(`${HISTORY}/abc`).set(bearer('planner')).expect(400);
  });
});

describe('US-SUP-12: tải lại và xem nội dung file gốc', () => {
  const FILE_NAME = 'On Hand (Cut off 06h 261026).xlsx';
  const content = toXlsx({
    Sheet1: [['Mã kho', 'Mã NL', 'Tồn (kg)'], ...Array.from({ length: 23 }, (_, i) => ['W01', `RM${String(i + 1).padStart(3, '0')}`, (i + 1) * 10])],
    'Ghi chú': [['Bacillus subtilis']],
  });
  const binary = (r: NodeJS.ReadableStream, cb: (err: Error | null, body: Buffer) => void) => {
    const chunks: Buffer[] = [];
    r.on('data', (c: Buffer) => chunks.push(c));
    r.on('end', () => cb(null, Buffer.concat(chunks)));
  };
  beforeEach(() => {
    fakes.history.batches = [batchRow({ batchId: 7308, fileName: FILE_NAME }), batchRow({ batchId: 7309, fileName: 'Đã dọn.xlsx' })];
    fakes.storage.finalized.set(`ONHAND/7308_${FILE_NAME}`, new Uint8Array(content));
  });

  it('AC-SUP-12.6: không token → 401; thiếu import.view (FACTORY, VIEWER) → 403', async () => {
    for (const url of [`${HISTORY}/7308/file`, `${HISTORY}/7308/content`]) {
      await http().get(url).expect(401);
      for (const who of ['factory', 'viewer'] as Who[]) expect((await http().get(url).set(bearer(who)).expect(403)).body.error.code).toBe('FORBIDDEN');
    }
  });

  it('AC-SUP-12.2: tải file gốc → 200, đúng từng byte, kiểu xlsx, tên gốc trong Content-Disposition', async () => {
    const res = await http().get(`${HISTORY}/7308/file`).set(bearer('admin')).buffer(true).parse(binary).expect(200);
    expect(res.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(res.headers['content-disposition']).toBe(
      `attachment; filename="${FILE_NAME}"; filename*=UTF-8''On%20Hand%20%28Cut%20off%2006h%20261026%29.xlsx`,
    );
    expect(res.headers['cache-control']).toBe('no-store');
    expect(Buffer.compare(res.body as Buffer, content)).toBe(0);
  });

  it('AC-SUP-12.3: xem nội dung: sheet đầu mặc định, tiêu đề, phân trang 10 / 20 / tất cả, tìm, chọn sheet', async () => {
    const res = await http().get(`${HISTORY}/7308/content`).query({ pageSize: '10', page: 3 }).set(bearer('planner')).expect(200);
    expect(res.body.data.sheets).toEqual(['Sheet1', 'Ghi chú']);
    expect(res.body.data.activeSheet).toBe('Sheet1');
    expect(res.body.data.columnCount).toBe(3);
    expect(res.body.data.header).toEqual({ rowNumber: 1, cells: ['Mã kho', 'Mã NL', 'Tồn (kg)'] });
    expect(res.body.data.rows).toEqual([
      { rowNumber: 22, cells: ['W01', 'RM021', 210] },
      { rowNumber: 23, cells: ['W01', 'RM022', 220] },
      { rowNumber: 24, cells: ['W01', 'RM023', 230] },
    ]);
    expect(res.body.meta).toEqual({ page: 3, pageSize: 10, totalItems: 23, totalPages: 3 });
    expect(res.body.data.batch).toMatchObject({ batchId: 7308, fileName: FILE_NAME });
    expect(res.body.data.batch).not.toHaveProperty('fileChecksum');

    const def = await http().get(`${HISTORY}/7308/content`).set(bearer('planner')).expect(200);
    expect(def.body.meta).toEqual({ page: 1, pageSize: 20, totalItems: 23, totalPages: 2 });
    const all = await http().get(`${HISTORY}/7308/content`).query({ pageSize: 'all' }).set(bearer('planner')).expect(200);
    expect(all.body.data.rows).toHaveLength(23);
    const found = await http().get(`${HISTORY}/7308/content`).query({ search: 'rm01' }).set(bearer('planner')).expect(200);
    expect(found.body.data.rows.map((r: { cells: unknown[] }) => r.cells[1])).toEqual(['RM010', 'RM011', 'RM012', 'RM013', 'RM014', 'RM015', 'RM016', 'RM017', 'RM018', 'RM019']);
    const note = await http().get(`${HISTORY}/7308/content`).query({ sheet: 'Ghi chú' }).set(bearer('planner')).expect(200);
    expect(note.body.data).toMatchObject({ activeSheet: 'Ghi chú', header: { rowNumber: 1, cells: ['Bacillus subtilis'] }, rows: [] });
  });

  it('AC-SUP-12.5: lần nạp không có → 404; file không còn trên đĩa → 404 nêu rõ; tham số sai → 400', async () => {
    for (const suffix of ['file', 'content']) {
      expect((await http().get(`${HISTORY}/9999/${suffix}`).set(bearer('planner')).expect(404)).body.error.code).toBe('NOT_FOUND');
      expect((await http().get(`${HISTORY}/7309/${suffix}`).set(bearer('planner')).expect(404)).body.error.message).toBe('File gốc của lần nạp số 7309 không còn trên máy chủ');
      await http().get(`${HISTORY}/abc/${suffix}`).set(bearer('planner')).expect(400);
    }
    for (const q of [{ pageSize: '15' }, { sheet: 'x'.repeat(32) }]) {
      expect((await http().get(`${HISTORY}/7308/content`).query(q).set(bearer('planner')).expect(400)).body.error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('Ứng dụng thật (AppModule) và Swagger', () => {
  let real: INestApplication;
  beforeAll(async () => {
    real = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await real.init();
  });
  afterAll(async () => {
    await real?.close();
  });

  it('route F03b đã gắn Guard: không token → 401', async () => {
    for (const url of [SET_PREVIEW, SET_COMMIT, FC_PREVIEW, FC_COMMIT]) await request(real.getHttpServer()).post(url).expect(401);
    await request(real.getHttpServer()).get(HISTORY).expect(401);
  });

  it('Swagger có đủ đường dẫn F03b, cần Bearer; nạp file là multipart', async () => {
    const spec = apiSpec(real) as {
      paths: Record<string, Record<string, { security?: unknown[]; requestBody?: { content: Record<string, unknown> } }>>;
    };
    const paths = Object.fromEntries(Object.entries(spec.paths).filter(([p]) => p.startsWith('/api/v1/imports')));
    expect(Object.keys(paths).sort()).toEqual([
      '/api/v1/imports',
      '/api/v1/imports/daily-set',
      '/api/v1/imports/daily-set/preview',
      '/api/v1/imports/erp/daily-set',
      '/api/v1/imports/erp/daily-set/preview',
      '/api/v1/imports/erp/status',
      '/api/v1/imports/folder/daily-set',
      '/api/v1/imports/folder/daily-set/preview',
      '/api/v1/imports/folder/dates',
      '/api/v1/imports/forecast',
      '/api/v1/imports/forecast/preview',
      '/api/v1/imports/forecast/selection',
      '/api/v1/imports/forecast/selections',
      '/api/v1/imports/forecast/versions',
      '/api/v1/imports/master-data',
      '/api/v1/imports/master-data/preview',
      '/api/v1/imports/{batch}',
      '/api/v1/imports/{batch}/content',
      '/api/v1/imports/{batch}/file',
    ]);
    for (const [p, ops] of Object.entries(paths)) {
      for (const op of Object.values(ops)) expect(op.security, p).toEqual([{ bearer: [] }]);
      if (p === '/api/v1/imports' || p.startsWith('/api/v1/imports/{batch}') || p.endsWith('/forecast/versions') || p.endsWith('/forecast/selections')) expect(Object.keys(ops)).toEqual(['get']);
      else if (p.endsWith('/forecast/selection')) expect(Object.keys(ops)).toEqual(['put']);
      else if (p.endsWith('/erp/status') || p.endsWith('/folder/dates')) expect(Object.keys(ops)).toEqual(['get']);
      else if (p.includes('/imports/folder/')) expect(Object.keys(ops.post.requestBody?.content ?? {})).toEqual(['application/json']); // B2: chỉ JSON (ngày), không nhận file hay đường dẫn
      else if (p.includes('/imports/erp/')) expect(Object.keys(ops.post.requestBody?.content ?? {})).toEqual(['application/json']); // B3: chỉ JSON (ngày), không nhận file hay URL
      else expect(Object.keys(ops.post.requestBody?.content ?? {})).toEqual(['multipart/form-data']);
    }
  });
});

// B3 (AC-SUP-04.8 → .14): lấy bộ 5 file từ ERP giả lập qua HTTP thật (Guard, ValidationPipe, Exception Filter thật); cổng ERP là bản giả.
describe('B3 /imports/erp: lấy bộ 5 file từ ERP', () => {
  const ERP_STATUS = '/api/v1/imports/erp/status';
  const ERP_PREVIEW = '/api/v1/imports/erp/daily-set/preview';
  const ERP_COMMIT = '/api/v1/imports/erp/daily-set';
  const D = '2026-10-06';
  const post = (url: string, who: Who, body: unknown) => http().post(url).set(bearer(who)).send(body as object);
  const checksums = () => Object.fromEntries(erpFilesFromSet().map((f) => [f.type, sha256Hex(f.content)]));

  beforeEach(() => {
    fakes.erp.configured = true;
    fakes.erp.reachable = true;
    fakes.erp.calls.length = 0;
    fakes.erp.editListing = null;
    fakes.erp.failDownload = null;
    fakes.erp.byDate.clear();
    fakes.erp.byDate.set(D, erpFilesFromSet());
  });

  it('AC-SUP-04.14: không token → 401 ở cả 3 route', async () => {
    await http().get(ERP_STATUS).expect(401);
    await http().post(ERP_PREVIEW).send({ date: D }).expect(401);
    await http().post(ERP_COMMIT).send({ date: D, checksums: {} }).expect(401);
    expect(fakes.erp.calls).toEqual([]);
  });

  it('AC-SUP-04.14: FACTORY, VIEWER, vai trò phạm vi ASSIGNED có import.run → 403, ERP chưa bị gọi, không ghi', async () => {
    for (const who of ['factory', 'viewer', 'assignedImporter'] as Who[]) {
      expect((await http().get(ERP_STATUS).set(bearer(who)).expect(403)).body.error.code).toBe('FORBIDDEN');
      await post(ERP_PREVIEW, who, { date: D }).expect(403);
      await post(ERP_COMMIT, who, { date: D, checksums: checksums() }).expect(403);
    }
    expect(fakes.erp.calls).toEqual([]);
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-04.11: status chỉ trả configured, defaultSourceId, sources[{id, label, host, reachable}]; chưa cấu hình → không gọi ra ngoài', async () => {
    const ok = await http().get(ERP_STATUS).set(bearer('planner')).expect(200);
    expect(ok.body.data).toEqual({ configured: true, defaultSourceId: 'default', sources: [{ id: 'default', label: 'ERP', host: 'erp.test:4100', reachable: true }] });
    fakes.erp.configured = false;
    fakes.erp.calls.length = 0;
    const off = await http().get(ERP_STATUS).set(bearer('planner')).expect(200);
    expect(off.body.data).toEqual({ configured: false, defaultSourceId: null, sources: [] });
    expect(fakes.erp.calls).toEqual([]);
  });

  it('AC-SUP-04.8: xem trước từ ERP → 200, cùng hình dạng xem trước bộ 5 file + erp.files, không ghi', async () => {
    const res = await post(ERP_PREVIEW, 'planner', { date: D }).expect(200);
    expect(res.body.data.canCommit).toBe(true);
    expect(res.body.data.snapshotDate).toBe('2026-10-05');
    expect(res.body.data.files).toHaveLength(5);
    expect(res.body.data.erp.files.map((f: { type: string }) => f.type)).toEqual(['ON_HAND', 'MOVEMENT', 'PO_PENDING', 'PO_RECEIPT', 'TRANSFER_ORDER']);
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-04.10: body có thêm url, host, path hay type → 400, ERP chưa bị gọi', async () => {
    for (const extra of [{ url: 'http://169.254.169.254/latest/meta-data' }, { host: 'evil.test' }, { path: '/etc/passwd' }, { type: 'ON_HAND' }, { baseUrl: 'http://evil.test' }]) {
      const res = await post(ERP_PREVIEW, 'planner', { date: D, ...extra }).expect(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
      await post(ERP_COMMIT, 'planner', { date: D, checksums: checksums(), ...extra }).expect(400);
    }
    expect(fakes.erp.calls).toEqual([]);
  });

  it('AC-SUP-04.13: ngày thiếu, sai dạng, tương lai → 400, ERP chưa bị gọi', async () => {
    for (const body of [{}, { date: '' }, { date: '17/11/2026' }, { date: '2026-02-30' }, { date: '2999-01-01' }, { date: 20261006 }, { date: '2026-10-06&type=x' }]) {
      expect((await post(ERP_PREVIEW, 'planner', body).expect(400)).body.error.code, JSON.stringify(body)).toBe('VALIDATION_ERROR');
    }
    expect(fakes.erp.calls).toEqual([]);
  });

  it('AC-SUP-04.13: ERP thiếu một loại → 200, canCommit = false và nêu loại thiếu (BR-17), không ghi', async () => {
    fakes.erp.byDate.set(D, erpFilesFromSet(undefined, ['TRANSFER_ORDER']));
    const res = await post(ERP_PREVIEW, 'planner', { date: D }).expect(200);
    expect(res.body.data.canCommit).toBe(false);
    expect(JSON.stringify(res.body.data.setErrors)).toContain('Thiếu file');
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-04.9: ghi từ ERP → 201, MỘT transaction, file gốc lưu theo tên ERP; nhật ký nguồn ERP_API', async () => {
    const res = await post(ERP_COMMIT, 'planner', { date: D, checksums: checksums() }).expect(201);
    expect(res.body.data.snapshotDate).toBe('2026-10-05');
    expect(res.body.data.batches).toHaveLength(5);
    expect(fakes.uow.runs).toBe(1);
    expect(fakes.storage.finalized.size).toBe(5);
    const audit = fakes.uow.committed.find((o) => o.op === 'writeAudit')?.args as { detail: string };
    expect(audit.detail).toContain('[nguồn ERP_API:default]');
  });

  it('AC-SUP-04.9: thiếu checksums → 400; checksums lệch (ERP đã đổi) → 409; thiếu confirmBackfill khi nạp bù → 409; không ghi', async () => {
    await post(ERP_COMMIT, 'planner', { date: D }).expect(400);
    const stale = { ...checksums(), ON_HAND: 'f'.repeat(64) };
    const conflict = await post(ERP_COMMIT, 'planner', { date: D, checksums: stale }).expect(409);
    expect(conflict.body.error.code).toBe('CONFLICT');
    expect(fakes.uow.runs).toBe(0);
    fakes.lookup.latest = { ONHAND: '2026-10-20' };
    await post(ERP_COMMIT, 'planner', { date: D, checksums: checksums() }).expect(409);
    expect(fakes.uow.runs).toBe(0);
    await post(ERP_COMMIT, 'planner', { date: D, checksums: checksums(), confirmBackfill: true }).expect(201);
  });

  it('AC-SUP-04.27, .28: ADMIN (system-config.edit) thấy connection ở xem trước và ghi; PLANNER không có trường connection; không có khóa hay header', async () => {
    const adminPrev = await post(ERP_PREVIEW, 'admin', { date: D }).expect(200);
    expect(adminPrev.body.data.connection).toMatchObject({ sourceId: 'default', label: 'ERP', baseUrl: 'http://erp.test:4100' });
    expect(adminPrev.body.data.connection.calls).toHaveLength(6);
    expect(adminPrev.body.data.connection.calls[0]).toMatchObject({ method: 'GET', path: `/api/erp/v1/exports?date=${D}`, status: 200 });
    const plannerPrev = await post(ERP_PREVIEW, 'planner', { date: D }).expect(200);
    expect('connection' in plannerPrev.body.data).toBe(false);
    const adminCommit = await post(ERP_COMMIT, 'admin', { date: D, checksums: checksums() }).expect(201);
    expect(adminCommit.body.data.connection.calls).toHaveLength(6);
    const plannerCommit = await post(ERP_COMMIT, 'planner', { date: D, checksums: checksums() }).expect(201);
    expect('connection' in plannerCommit.body.data).toBe(false);
    expect(JSON.stringify([adminPrev.body, adminCommit.body])).not.toMatch(/x-api-key|apikey|api_key/i);
  });

  it('AC-SUP-04.25: sourceId: lạ hoặc sai dạng → 400 chưa gọi ra ngoài; đúng → dùng nguồn đó; body có apiKey, key, baseUrl → 400; status liệt kê nguồn', async () => {
    const other = new FakeErp();
    other.id = 'erp-offline';
    other.label = 'ERP mất kết nối (demo)';
    other.host = 'erp-offline.invalid:4100';
    other.byDate.set(D, erpFilesFromSet());
    fakes.erpSources.list.push(other);
    try {
      for (const sourceId of ['khong-co', 'A B', '../x', 'http://evil.test', 'ERP-OFFLINE']) await post(ERP_PREVIEW, 'planner', { date: D, sourceId }).expect(400);
      for (const extra of [{ apiKey: 'x' }, { key: 'x' }, { baseUrl: 'http://evil.test' }, { sourceUrl: 'http://evil.test' }]) {
        await post(ERP_PREVIEW, 'planner', { date: D, sourceId: 'erp-offline', ...extra }).expect(400);
        await post(ERP_COMMIT, 'planner', { date: D, sourceId: 'erp-offline', checksums: checksums(), ...extra }).expect(400);
      }
      expect(fakes.erp.calls).toEqual([]);
      expect(other.calls).toEqual([]);
      const prev = await post(ERP_PREVIEW, 'planner', { date: D, sourceId: 'erp-offline' }).expect(200);
      expect(prev.body.data.erp).toMatchObject({ sourceId: 'erp-offline', label: 'ERP mất kết nối (demo)', host: 'erp-offline.invalid:4100' });
      expect(fakes.erp.calls).toEqual([]);
      const st = await http().get(ERP_STATUS).set(bearer('planner')).expect(200);
      expect(st.body.data.sources.map((x: { id: string }) => x.id)).toEqual(['default', 'erp-offline']);
      const done = await post(ERP_COMMIT, 'planner', { date: D, sourceId: 'erp-offline', checksums: checksums() }).expect(201);
      expect(done.body.data.batches).toHaveLength(5);
      expect((fakes.uow.committed.find((o) => o.op === 'writeAudit')?.args as { detail: string }).detail).toContain('[nguồn ERP_API:erp-offline]');
    } finally {
      fakes.erpSources.list.pop();
    }
  });

  it('AC-SUP-04.12: ERP lỗi → 424 (không 5xx: Cloudflare thay phản hồi 5xx), chưa cấu hình → 424; mã chi tiết ổn định, thân JSON, không lộ khóa hay địa chỉ', async () => {
    const { FailedDependencyError } = await import('../../src/common/errors.js');
    fakes.erp.failDownload = new FailedDependencyError('ERP trả lỗi', 'ERP_BAD_RESPONSE');
    const bad = await post(ERP_PREVIEW, 'planner', { date: D }).expect(424);
    expect(bad.headers['content-type']).toMatch(/application\/json/);
    expect(bad.body.error).toMatchObject({ code: 'ERP_BAD_RESPONSE', message: 'ERP trả lỗi' });
    fakes.erp.failDownload = null;
    fakes.erp.configured = false;
    const off = await post(ERP_PREVIEW, 'planner', { date: D }).expect(424);
    expect(off.body.error.code).toBe('ERP_NOT_CONFIGURED');
    expect(JSON.stringify([bad.body, off.body])).not.toMatch(/KHOA|X-API-Key|127\.0\.0\.1|localhost/i);
  });
});

// B2 (AC-SUP-04.16 → .22): nạp từ thư mục ngày ở máy chủ qua HTTP thật (Guard, ValidationPipe, Exception Filter thật); cổng thư mục là bản giả.
describe('B2 /imports/folder: nạp từ thư mục ngày ở máy chủ', () => {
  const DATES = '/api/v1/imports/folder/dates';
  const PREVIEW = '/api/v1/imports/folder/daily-set/preview';
  const COMMIT = '/api/v1/imports/folder/daily-set';
  const D = '2026-10-06';
  const post = (url: string, who: Who, body: unknown) => http().post(url).set(bearer(who)).send(body as object);
  const checksums = () => Object.fromEntries(folderFilesFromSet().map((f) => [f.type, f.sha256]));

  beforeEach(() => {
    fakes.folder.calls.length = 0;
    fakes.folder.byDate.clear();
    fakes.folder.set(D, folderFilesFromSet());
  });

  it('AC-SUP-04.21: không token → 401 ở cả 3 route; FACTORY, VIEWER, vai trò ASSIGNED → 403, thư mục chưa bị đọc', async () => {
    await http().get(DATES).expect(401);
    await http().post(PREVIEW).send({ date: D }).expect(401);
    await http().post(COMMIT).send({ date: D, checksums: {} }).expect(401);
    for (const who of ['factory', 'viewer', 'assignedImporter'] as Who[]) {
      expect((await http().get(DATES).set(bearer(who)).expect(403)).body.error.code).toBe('FORBIDDEN');
      await post(PREVIEW, who, { date: D }).expect(403);
      await post(COMMIT, who, { date: D, checksums: checksums() }).expect(403);
    }
    expect(fakes.folder.calls).toEqual([]);
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-04.16: danh sách ngày → 200 [{date, folder, fileCount}]', async () => {
    const res = await http().get(DATES).set(bearer('planner')).expect(200);
    expect(res.body.data).toEqual([{ date: D, folder: '061026', fileCount: 5 }]);
  });

  it('AC-SUP-04.16: xem trước từ thư mục → 200, cùng hình dạng xem trước bộ 5 file + folder.files, folder.ignored; không ghi', async () => {
    fakes.folder.set(D, folderFilesFromSet(), [{ name: 'ghi-chu.txt', reason: 'notXlsx' }]);
    const res = await post(PREVIEW, 'planner', { date: D }).expect(200);
    expect(res.body.data.canCommit).toBe(true);
    expect(res.body.data.snapshotDate).toBe('2026-10-05');
    expect(res.body.data.folder.files.map((f: { type: string }) => f.type)).toEqual(['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER']);
    expect(res.body.data.folder.ignored).toEqual([{ name: 'ghi-chu.txt', reason: 'notXlsx' }]);
    expect(JSON.stringify(res.body)).not.toMatch(/[A-Za-z]:\\|\/opt\/|storage|imports\//); // không lộ đường dẫn máy chủ
    expect(fakes.uow.runs).toBe(0);
  });

  it('AC-SUP-04.18: body có path, folder, dir, name, url, type → 400, thư mục chưa bị đọc', async () => {
    for (const extra of [{ path: '../../etc' }, { folder: '061026' }, { dir: '/opt' }, { name: 'ONHAND' }, { url: 'file:///etc/passwd' }, { type: 'ONHAND' }]) {
      expect((await post(PREVIEW, 'planner', { date: D, ...extra }).expect(400)).body.error.code).toBe('VALIDATION_ERROR');
      await post(COMMIT, 'planner', { date: D, checksums: checksums(), ...extra }).expect(400);
    }
    expect(fakes.folder.calls).toEqual([]);
  });

  it('AC-SUP-04.18: ngày kiểu đường dẫn, ngày sai dạng hoặc tương lai → 400, thư mục chưa bị đọc', async () => {
    for (const body of [{}, { date: '' }, { date: '..' }, { date: '../../etc/passwd' }, { date: '061026' }, { date: '2026-10-06/../..' }, { date: '2999-01-01' }, { date: 20261006 }]) {
      expect((await post(PREVIEW, 'planner', body).expect(400)).body.error.code, JSON.stringify(body)).toBe('VALIDATION_ERROR');
    }
    expect(fakes.folder.calls).toEqual([]);
  });

  it('AC-SUP-04.20: thư mục nạp không đọc được → 424 FOLDER_UNAVAILABLE (JSON, không 5xx) ở cả danh sách ngày, xem trước, ghi', async () => {
    const { FailedDependencyError } = await import('../../src/common/errors.js');
    fakes.folder.fail = new FailedDependencyError('Không đọc được thư mục nạp trên máy chủ', 'FOLDER_UNAVAILABLE');
    try {
      const list = await http().get(DATES).set(bearer('planner')).expect(424);
      expect(list.headers['content-type']).toMatch(/application\/json/);
      expect(list.body.error).toMatchObject({ code: 'FOLDER_UNAVAILABLE', message: 'Không đọc được thư mục nạp trên máy chủ' });
      expect((await post(PREVIEW, 'planner', { date: D }).expect(424)).body.error.code).toBe('FOLDER_UNAVAILABLE');
      expect((await post(COMMIT, 'planner', { date: D, checksums: checksums() }).expect(424)).body.error.code).toBe('FOLDER_UNAVAILABLE');
      expect(fakes.uow.runs).toBe(0);
    } finally {
      fakes.folder.fail = null;
    }
  });

  it('AC-SUP-04.20: ngày chưa có thư mục → 404; thiếu loại → 200, canCommit = false (BR-17)', async () => {
    expect((await post(PREVIEW, 'planner', { date: '2026-10-07' }).expect(404)).body.error.code).toBe('NOT_FOUND');
    await post(COMMIT, 'planner', { date: '2026-10-07', checksums: {} }).expect(404);
    fakes.folder.set(D, folderFilesFromSet(undefined, ['TRANSFER']));
    const res = await post(PREVIEW, 'planner', { date: D }).expect(200);
    expect(res.body.data.canCommit).toBe(false);
    expect(JSON.stringify(res.body.data.setErrors)).toContain('Thiếu file');
  });

  it('AC-SUP-04.17: ghi từ thư mục → 201, MỘT transaction, lưu file gốc; nhật ký nguồn FOLDER', async () => {
    const res = await post(COMMIT, 'planner', { date: D, checksums: checksums() }).expect(201);
    expect(res.body.data.snapshotDate).toBe('2026-10-05');
    expect(res.body.data.batches).toHaveLength(5);
    expect(fakes.uow.runs).toBe(1);
    expect(fakes.storage.finalized.size).toBe(5);
    const audit = fakes.uow.committed.find((o) => o.op === 'writeAudit')?.args as { detail: string } | undefined;
    expect(audit?.detail).toContain('[nguồn FOLDER]');
  });

  it('AC-SUP-04.17: thiếu checksums → 400; thư mục đã đổi → 409; thiếu confirmBackfill khi nạp bù → 409; không ghi', async () => {
    await post(COMMIT, 'planner', { date: D }).expect(400);
    expect((await post(COMMIT, 'planner', { date: D, checksums: { ...checksums(), ONHAND: 'f'.repeat(64) } }).expect(409)).body.error.code).toBe('CONFLICT');
    expect(fakes.uow.runs).toBe(0);
    fakes.lookup.latest = { ONHAND: '2026-10-20' };
    await post(COMMIT, 'planner', { date: D, checksums: checksums() }).expect(409);
    expect(fakes.uow.runs).toBe(0);
    await post(COMMIT, 'planner', { date: D, checksums: checksums(), confirmBackfill: true }).expect(201);
  });
});
