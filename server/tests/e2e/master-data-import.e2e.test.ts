// E2E API F03a nạp Master Data (plan TASK-B04) qua HTTP thật: Controller, multer, Guard toàn cục, Service, bộ đọc Excel,
// JWT, Exception Filter THẬT; repository ghi, tra lần nạp, kho file gốc là bản giả. Không cần CSDL (SP kiểm ở
// tests/db/import.db.test.ts). File gửi lên là workbook ẢO dựng trong code (BR-30), không dùng file Excel thật.
import 'reflect-metadata';
import { Module, type INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { configureApp } from '../../src/app.setup.js';
import { AppModule } from '../../src/app.module.js';
import { AUDIT_WRITER } from '../../src/common/audit/audit-writer.js';
import { CommonModule } from '../../src/common/common.module.js';
import { MAX_UPLOAD_BYTES } from '../../src/common/http/xlsx-upload.js';
import { AppConfigModule } from '../../src/config/config.module.js';
import { DatabaseModule } from '../../src/database/database.module.js';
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
import { XlsxMasterDataFileReader } from '../../src/modules/import/infrastructure/xlsx-master-data-file-reader.js';
import {
  IMPORT_BATCH_LOOKUP,
  MASTER_DATA_FILE_READER,
  MASTER_DATA_IMPORT_REPOSITORY,
  RAW_FILE_STORAGE,
} from '../../src/modules/import/ports.js';
import { FakeAuthUserRepository, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { FakeImportBatchLookup, FakeMasterDataImportRepository, MemoryRawFileStorage } from '../support/importFakes.js';
import { masterWorkbookRows, toXlsx } from '../support/masterDataWorkbook.js';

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
const PREVIEW = '/api/v1/imports/master-data/preview';
const COMMIT = '/api/v1/imports/master-data';

let app: INestApplication;
let repo: FakeMasterDataImportRepository;
let storage: MemoryRawFileStorage;
let audit: RecordingAuditWriter;
const tok = {} as Record<Who, string>;
const http = () => request(app.getHttpServer());
const bearer = (who: Who) => ({ Authorization: `Bearer ${tok[who]}` });
const upload = (url: string, who: Who, content: Buffer, name = 'Master Data.xlsx') =>
  http().post(url).set(bearer(who)).attach('file', content, name);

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

  repo = new FakeMasterDataImportRepository();
  storage = new MemoryRawFileStorage();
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
      { provide: MASTER_DATA_FILE_READER, useClass: XlsxMasterDataFileReader },
      { provide: IMPORT_BATCH_LOOKUP, useValue: new FakeImportBatchLookup() },
      { provide: MASTER_DATA_IMPORT_REPOSITORY, useValue: repo },
      { provide: RAW_FILE_STORAGE, useValue: storage },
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

describe('AC-03a.09: đăng nhập, quyền, phạm vi', () => {
  it('không token → 401 ở cả hai route', async () => {
    for (const url of [PREVIEW, COMMIT]) await http().post(url).attach('file', toXlsx(masterWorkbookRows()), 'm.xlsx').expect(401);
  });

  it('thiếu import.run (VIEWER, FACTORY) → 403', async () => {
    for (const who of ['viewer', 'factory'] as Who[]) {
      for (const url of [PREVIEW, COMMIT]) {
        const res = await upload(url, who, toXlsx(masterWorkbookRows())).expect(403);
        expect(res.body.error.code).toBe('FORBIDDEN');
      }
    }
    expect(repo.calls).toHaveLength(0);
  });

  it('F7: vai trò ASSIGNED có import.run → 403 kèm lý do phạm vi', async () => {
    for (const url of [PREVIEW, COMMIT]) {
      const res = await upload(url, 'assignedImporter', toXlsx(masterWorkbookRows())).expect(403);
      expect(res.body.error.message).toBe('Nạp Master Data cần vai trò có phạm vi tất cả nhà máy');
    }
    expect(repo.calls).toHaveLength(0);
  });
});

describe('AC-03a.10: kiểm file tải lên', () => {
  it('không gửi file → 400', async () => {
    const res = await http().post(PREVIEW).set(bearer('planner')).field('ghichu', 'x').expect(400);
    expect(res.body.error.details).toEqual([{ field: 'file', message: 'Chưa chọn file' }]);
  });

  it('sai đuôi, đổi đuôi (nội dung không phải ZIP), file rỗng → 400', async () => {
    const cases: [Buffer, string, string][] = [
      [toXlsx(masterWorkbookRows()), 'master.csv', 'Chỉ nhận file .xlsx'],
      [Buffer.from('MZ\x90\x00 chương trình'), 'master.xlsx', 'Nội dung không phải file Excel .xlsx'],
      [Buffer.alloc(0), 'master.xlsx', 'Chưa chọn file'],
    ];
    for (const [content, name, message] of cases) {
      const res = await upload(COMMIT, 'planner', content, name).expect(400);
      expect(res.body.error.message).toBe(message);
    }
    expect(repo.calls).toHaveLength(0);
  });

  it('gửi sai tên trường → 400', async () => {
    await http().post(PREVIEW).set(bearer('planner')).attach('tep', toXlsx(masterWorkbookRows()), 'm.xlsx').expect(400);
  });

  it('lớn hơn 20 MB → 413, không ghi', async () => {
    const big = Buffer.alloc(MAX_UPLOAD_BYTES + 1, 0x41);
    big.write('PK\x03\x04', 0, 'latin1');
    const res = await upload(COMMIT, 'planner', big).expect(413);
    expect(res.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(repo.calls).toHaveLength(0);
  });
});

describe('Xem trước', () => {
  it('AC-03a.01: file hợp lệ → 200, số dòng từng sheet, không ghi; tên file tiếng Việt giữ nguyên', async () => {
    const res = await upload(PREVIEW, 'planner', toXlsx(masterWorkbookRows()), 'Dữ liệu chính.xlsx').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({
      fileName: 'Dữ liệu chính.xlsx',
      totalRows: 11,
      sheetRows: { plants: 2, items: 3, plantItems: 4, vendors: 2 },
      errors: [],
      canCommit: true,
      alreadyImported: null,
    });
    expect(repo.calls).toHaveLength(0);
    expect(storage.saved.size).toBe(0);
  });

  it('AC-03a.06: thiếu cột → 200, canCommit false, lỗi nêu đúng tên cột', async () => {
    const wb = masterWorkbookRows();
    wb.Plants = wb.Plants.map((r) => r.slice(0, 4));
    const res = await upload(PREVIEW, 'planner', toXlsx(wb)).expect(200);
    expect(res.body.data.canCommit).toBe(false);
    expect(res.body.data.errors).toContainEqual({ sheet: 'Plants', message: 'Thiếu cột bắt buộc: Org codes' });
  });
});

describe('Ghi', () => {
  it('AC-03a.06: thiếu cột → 400, error.details nêu "Org codes", không có lần nạp mới', async () => {
    const wb = masterWorkbookRows();
    wb.Plants = wb.Plants.map((r) => r.slice(0, 4));
    const res = await upload(COMMIT, 'planner', toXlsx(wb)).expect(400);
    expect(res.body.error.details).toContainEqual({ field: 'Plants', message: 'Thiếu cột bắt buộc: Org codes' });
    expect(repo.calls).toHaveLength(0);
  });

  it('AC-03a.07: lỗi dòng → 400 kèm sheet · dòng · cột của từng lỗi', async () => {
    const wb = masterWorkbookRows();
    wb.Items[3] = ['ZZM003', 'NL thử C', 'Đạm', 'Ngoài premix', 'Xá', null, 'Tấn', 'RAW'];
    wb.Vendors.push(['ZZV01', 'Trùng mã', 'LOC_RM', null]);
    const res = await upload(COMMIT, 'planner', toXlsx(wb)).expect(400);
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        { field: 'Items · dòng 4 · UOM', message: 'Đơn vị "Tấn" không phải Kg' },
        { field: 'Vendors · dòng 4 · Vendor account', message: 'Trùng với dòng 2' },
      ]),
    );
    expect(repo.calls).toHaveLength(0);
  });

  it('AC-ADM-04.4: ADMIN không còn import.run (Q2) → nạp 403, không ghi gì', async () => {
    const before = repo.calls.length;
    await upload(COMMIT, 'admin', toXlsx(masterWorkbookRows())).expect(403);
    expect(repo.calls.length).toBe(before);
  });

  it('AC-03a.02: file hợp lệ → 201, số đếm theo bảng, file gốc đã lưu', async () => {
    const before = repo.calls.length;
    const res = await upload(COMMIT, 'planner', toXlsx(masterWorkbookRows())).expect(201);
    expect(res.body.message).toBe('Đã nạp Master Data');
    expect(res.body.data.totalRows).toBe(11);
    expect(res.body.data.counts.materials).toEqual({ inFile: 3, inserted: 3, updated: 0, unchanged: 0, reactivated: 0, deactivated: 0 });
    expect(repo.calls.length).toBe(before + 1);
    expect(repo.calls.at(-1)?.batch.actorUsername).toBe('thu.planner');
    expect(storage.saved.size).toBeGreaterThan(0);
  });

  it('AC-03a.08: SP THROW 50409 → 409 với thông báo của SP', async () => {
    repo.failWith = Object.assign(new Error('Mã kho đã thuộc nhà máy khác không có trong file: ZZW1 (đang thuộc ZZF9)'), { number: 50409 });
    try {
      const res = await upload(COMMIT, 'planner', toXlsx(masterWorkbookRows())).expect(409);
      expect(res.body.error.code).toBe('CONFLICT');
      expect(res.body.error.message).toContain('ZZW1');
    } finally {
      repo.failWith = null;
    }
  });

  it('nhật ký FAILURE khi file bị từ chối; không có mật khẩu, token trong nhật ký', async () => {
    const failures = audit.entries.filter((e) => e.action === 'import.master' && e.result === 'FAILURE');
    expect(failures.length).toBeGreaterThan(0);
    expect(JSON.stringify(audit.entries)).not.toContain(PASSWORD);
  });
});

describe('Ứng dụng thật (AppModule)', () => {
  let real: INestApplication;
  beforeAll(async () => {
    real = configureApp(await NestFactory.create(AppModule, { logger: false }));
    await real.init();
  });
  afterAll(async () => {
    await real?.close();
  });

  it('route đã gắn Guard: không token → 401', async () => {
    for (const url of [PREVIEW, COMMIT]) await request(real.getHttpServer()).post(url).expect(401);
  });

  it('Swagger có 2 đường dẫn nạp Master, chỉ POST multipart, cần Bearer', async () => {
    const spec = (await request(real.getHttpServer()).get('/api/docs-json').expect(200)).body as {
      paths: Record<string, Record<string, { security?: unknown[]; requestBody?: { content: Record<string, unknown> } }>>;
    };
    const paths = Object.keys(spec.paths).filter((p) => p.startsWith('/api/v1/imports'));
    expect(paths.sort()).toEqual([COMMIT, PREVIEW]);
    for (const p of paths) {
      expect(Object.keys(spec.paths[p])).toEqual(['post']);
      expect(spec.paths[p].post.security).toEqual([{ bearer: [] }]);
      expect(Object.keys(spec.paths[p].post.requestBody?.content ?? {})).toEqual(['multipart/form-data']);
    }
  });
});
