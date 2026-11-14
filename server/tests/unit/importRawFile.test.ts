// US-SUP-12: lưu file nạp theo <BatchID>_<tên file> (như bản FE), tải lại và xem nội dung file gốc.
// Ca safeFileName chép từ bản FE (server/tests/unit/LocalRawFileStorage.test.ts, TASK-046). Thư mục tạm của hệ điều hành, xóa sau mỗi ca.
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NotFoundError } from '../../src/common/errors.js';
import { asciiFileName, attachmentDisposition } from '../../src/common/http/content-disposition.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import type { SessionUser } from '../../src/modules/auth/ports.js';
import { LocalRawFileStorage, safeFileName, storedFileName } from '../../src/modules/import/infrastructure/local-raw-file-storage.js';
import { XlsxMasterDataFileReader } from '../../src/modules/import/infrastructure/xlsx-master-data-file-reader.js';
import { XlsxWorkbookContentReader } from '../../src/modules/import/infrastructure/xlsx-workbook-content-reader.js';
import type { WorkbookContent } from '../../src/modules/import/ports.js';
import {
  DownloadImportFileService,
  finalizeRawFiles,
  GetImportFileContentService,
  pageSheet,
} from '../../src/modules/import/services/import-file.services.js';
import { ImportMasterDataService } from '../../src/modules/import/services/import-master-data.service.js';
import { FakeClock, fakeUser, RecordingAuditWriter } from '../support/authFakes.js';
import { batchRow, FakeImportHistory } from '../support/importDailySetFakes.js';
import { FakeMasterDataImportRepository, MemoryRawFileStorage } from '../support/importFakes.js';
import { masterWorkbookRows, toXlsx } from '../support/masterDataWorkbook.js';

const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const bytes = (s: string) => new Uint8Array(Buffer.from(s, 'utf8'));

describe('safeFileName (chép từ bản FE)', () => {
  it('AC-SUP-12.4: loại bỏ path traversal kiểu ../ và ..\\', () => {
    expect(safeFileName('..\\..\\secret.xlsx')).toBe('secret.xlsx');
    expect(safeFileName('../../../etc/passwd')).toBe('passwd');
    expect(safeFileName('file/with/subpath.xlsx')).toBe('subpath.xlsx');
    expect(safeFileName('C:\\Windows\\System32\\cmd.exe')).toBe('cmd.exe');
    expect(safeFileName('..')).toBe('file');
  });

  it('làm sạch URL-encoded traversal, null byte, ký tự shell', () => {
    expect(safeFileName('%2e%2e%2fsecret.xlsx')).toBe('_2e_2e_2fsecret.xlsx');
    expect(safeFileName('report.xlsx\0.exe')).toBe('report.xlsx_.exe');
    expect(safeFileName('report;$(whoami).xlsx')).toBe('report__(whoami).xlsx');
  });

  it('giữ tiếng Việt có dấu, tên file thật của bộ ngày chốt; bỏ chấm đầu; rỗng → "file"; tối đa 150 ký tự', () => {
    expect(safeFileName('Báo cáo tồn kho & tiêu hao (BD) ngày 15-10.xlsx')).toBe('Báo cáo tồn kho _ tiêu hao (BD) ngày 15-10.xlsx');
    expect(safeFileName('7308_On Hand (Cut off 06h 261026).xlsx')).toBe('7308_On Hand (Cut off 06h 261026).xlsx');
    expect(safeFileName('....hidden_file.xlsx')).toBe('hidden_file.xlsx');
    expect(safeFileName('   ')).toBe('file');
    expect(safeFileName('///')).toBe('file');
    expect(safeFileName(`${'a'.repeat(200)}.xlsx`)).toHaveLength(150);
  });

  it('AC-SUP-12.1: tên cuối <BatchID>_<tên đã làm sạch>; BatchID không phải số nguyên dương → lỗi', () => {
    expect(storedFileName(7308, 'On Hand (Cut off 06h 261026).xlsx')).toBe('7308_On Hand (Cut off 06h 261026).xlsx');
    expect(storedFileName(5, '../../x.xlsx')).toBe('5_x.xlsx');
    for (const bad of [0, -1, 1.5, Number.NaN]) expect(() => storedFileName(bad, 'a.xlsx')).toThrow('BatchID không hợp lệ');
  });
});

describe('LocalRawFileStorage: lưu tạm → đổi tên → đọc', () => {
  let dir: string;
  let storage: LocalRawFileStorage;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'ptv3-raw-'));
    storage = new LocalRawFileStorage(dir);
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('AC-SUP-12.1: saveTemp ghi _tmp/<sha>.xlsx, finalize đổi tên sang <BatchID>_<tên> và xóa file tạm; nội dung giữ từng byte', async () => {
    const content = bytes('noi dung on hand');
    await storage.saveTemp('ONHAND', sha(content), content);
    expect(await readdir(path.join(dir, 'ONHAND', '_tmp'))).toEqual([`${sha(content)}.xlsx`]);
    const rel = await storage.finalize('ONHAND', sha(content), 7308, 'On Hand (Cut off 06h 261026).xlsx', content);
    expect(rel).toBe(path.join('ONHAND', '7308_On Hand (Cut off 06h 261026).xlsx'));
    expect(await readdir(path.join(dir, 'ONHAND', '_tmp'))).toEqual([]);
    expect(Buffer.compare(await readFile(path.join(dir, rel)), Buffer.from(content))).toBe(0);
  });

  it('AC-SUP-12.1: cùng nội dung cho hai lần nạp (file tạm đã bị lần trước lấy) → lần sau ghi bản riêng từ bộ nhớ', async () => {
    const content = bytes('cung noi dung');
    await storage.saveTemp('FORECAST', sha(content), content);
    await storage.saveTemp('FORECAST', sha(content), content); // lần nạp thứ hai dùng lại file tạm
    await storage.finalize('FORECAST', sha(content), 10, 'RM Usage W41.xlsx', content);
    await storage.finalize('FORECAST', sha(content), 11, 'RM Usage W41.xlsx', content);
    expect((await readdir(path.join(dir, 'FORECAST'))).sort()).toEqual(['10_RM Usage W41.xlsx', '11_RM Usage W41.xlsx', '_tmp']);
  });

  it('AC-SUP-12.2: read tìm theo BatchID + tên file; không có → null', async () => {
    const content = bytes('master');
    await storage.saveTemp('MASTER', sha(content), content);
    await storage.finalize('MASTER', sha(content), 12, 'Master Data.xlsx', content);
    expect(await storage.read({ batchType: 'MASTER', batchId: 12, fileName: 'Master Data.xlsx', fileChecksum: null })).toEqual(content);
    expect(await storage.read({ batchType: 'MASTER', batchId: 13, fileName: 'Master Data.xlsx', fileChecksum: null })).toBeNull();
  });

  it('AC-SUP-12.4: file cũ tên <sha>.xlsx (trước thay đổi) và file còn ở _tmp vẫn tìm được theo FileChecksum (kể cả chữ hoa)', async () => {
    const old = bytes('file nap truoc 14/11');
    await mkdir(path.join(dir, 'ONHAND'), { recursive: true });
    await writeFile(path.join(dir, 'ONHAND', `${sha(old)}.xlsx`), old);
    expect(await storage.read({ batchType: 'ONHAND', batchId: 1, fileName: 'On Hand.xlsx', fileChecksum: sha(old).toUpperCase() })).toEqual(old);

    const stuck = bytes('doi ten loi');
    await storage.saveTemp('POR', sha(stuck), stuck);
    expect(await storage.read({ batchType: 'POR', batchId: 2, fileName: 'PO receipt.xlsx', fileChecksum: sha(stuck) })).toEqual(stuck);
    // Ưu tiên tên mới khi có cả hai
    expect(storage.candidates({ batchType: 'POR', batchId: 2, fileName: 'PO receipt.xlsx', fileChecksum: sha(stuck) }).map((p) => path.relative(dir, p))).toEqual([
      path.join('POR', '2_PO receipt.xlsx'),
      path.join('POR', '_tmp', `${sha(stuck)}.xlsx`),
      path.join('POR', `${sha(stuck)}.xlsx`),
    ]);
  });

  it('AC-SUP-12.4: chống path traversal: tên file, checksum, loại lần nạp lạ không thoát khỏi thư mục', async () => {
    const outside = path.join(dir, '..', `ptv3-secret-${path.basename(dir)}.xlsx`);
    await writeFile(outside, 'bi mat');
    try {
      const traversal = `../../${path.basename(outside)}`;
      expect(await storage.read({ batchType: 'ONHAND', batchId: 1, fileName: traversal, fileChecksum: '../../etc/passwd' })).toBeNull();
      for (const p of storage.candidates({ batchType: 'ONHAND', batchId: 1, fileName: traversal, fileChecksum: '../x' })) {
        expect(p.startsWith(path.join(dir, 'ONHAND') + path.sep)).toBe(true);
      }
      await expect(storage.read({ batchType: '../..' as never, batchId: 1, fileName: 'a.xlsx', fileChecksum: null })).rejects.toThrow('Loại lần nạp không hợp lệ');
      await expect(storage.finalize('ONHAND', 'khong-phai-sha', 1, 'a.xlsx', bytes('x'))).rejects.toThrow('Checksum không hợp lệ');
    } finally {
      await rm(outside, { force: true });
    }
  });
});

describe('finalizeRawFiles và luồng nạp', () => {
  it('AC-SUP-12.1: đổi tên lỗi → chỉ log cảnh báo, không ném; các file khác vẫn đổi', async () => {
    const storage = new MemoryRawFileStorage();
    let calls = 0;
    const original = storage.finalize.bind(storage);
    storage.finalize = async (...args) => {
      calls += 1;
      if (calls === 1) throw new Error('EACCES');
      return original(...args);
    };
    const content = bytes('x');
    const done = await finalizeRawFiles(storage, [
      { batchType: 'ONHAND', checksum: sha(content), batchId: 1, fileName: 'a.xlsx', content },
      { batchType: 'MOVEMENT', checksum: sha(content), batchId: 2, fileName: 'b.xlsx', content },
    ]);
    expect(done).toBe(1);
    expect([...storage.finalized.keys()]).toEqual(['MOVEMENT/2_b.xlsx']);
  });

  it('AC-SUP-12.1: nạp Master thành công dù đổi tên lỗi (dữ liệu đã commit); file vẫn ở chỗ tạm theo checksum', async () => {
    const storage = new MemoryRawFileStorage();
    storage.finalizeFailWith = new Error('đĩa chỉ đọc');
    const repo = new FakeMasterDataImportRepository();
    const service = new ImportMasterDataService(new XlsxMasterDataFileReader(), repo, storage, new RecordingAuditWriter(), new FakeClock(Date.UTC(2026, 10, 14, 3, 0)).asAppClock());
    const planner: SessionUser = fakeUser(3, 'thu.planner', 'PLANNER', 'x').user;
    const content = toXlsx(masterWorkbookRows());
    const r = await service.execute({ user: planner, ipAddress: null, fileName: 'Master Data.xlsx', content });
    expect(r.batchId).toBe(100);
    expect(storage.saved.has(`MASTER/${sha(content)}`)).toBe(true);
    expect(storage.finalized.size).toBe(0);
  });
});

const sheet = (rows: WorkbookContent['rows'], firstRow = 1): WorkbookContent => ({ sheets: ['S1'], activeSheet: 'S1', firstRow, rows });

describe('pageSheet (hàm thuần)', () => {
  const rows = [
    [null, null],
    ['Mã NL', 'Tên', 'Kg'],
    ['RM001', 'Vitamin A', 1200],
    [null, '', null],
    ['RM002', 'Bacillus', 50.5],
    ['RM003', 'bacillus subtilis'],
  ];

  it('AC-SUP-12.3: tiêu đề = dòng có dữ liệu đầu tiên; bỏ dòng trống; số dòng theo Excel; số cột = dòng dài nhất; ô thiếu = null', () => {
    const r = pageSheet(sheet(rows, 3), toPageRequest({ pageSize: 'all' }));
    expect(r.columnCount).toBe(3);
    expect(r.header).toEqual({ rowNumber: 4, cells: ['Mã NL', 'Tên', 'Kg'] });
    expect(r.rows).toEqual([
      { rowNumber: 5, cells: ['RM001', 'Vitamin A', 1200] },
      { rowNumber: 7, cells: ['RM002', 'Bacillus', 50.5] },
      { rowNumber: 8, cells: ['RM003', 'bacillus subtilis', null] },
    ]);
    expect(r.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 3, totalPages: 1 });
  });

  it('AC-SUP-12.3: tìm không phân biệt hoa thường, cả ô số; phân trang 10 / 20 / 50 / tất cả', () => {
    const found = pageSheet(sheet(rows), toPageRequest({ search: 'BACILLUS', pageSize: '10' }));
    expect(found.rows.map((x) => x.cells[0])).toEqual(['RM002', 'RM003']);
    expect(found.meta.totalItems).toBe(2);
    expect(pageSheet(sheet(rows), toPageRequest({ search: '50.5' })).rows.map((x) => x.cells[0])).toEqual(['RM002']);

    const many = sheet([['Mã'], ...Array.from({ length: 55 }, (_, i) => [`RM${String(i + 1).padStart(3, '0')}`])]);
    for (const [size, count, pages] of [['10', 10, 6], ['20', 20, 3], ['50', 50, 2]] as const) {
      const p = pageSheet(many, toPageRequest({ pageSize: size, page: 2 }));
      expect(p.rows).toHaveLength(Math.min(count, 55 - count));
      expect(p.meta).toMatchObject({ page: 2, totalItems: 55, totalPages: pages });
    }
    expect(pageSheet(many, toPageRequest({ pageSize: '50', page: 2 })).rows[0]).toEqual({ rowNumber: 52, cells: ['RM051'] });
    expect(pageSheet(many, toPageRequest({ pageSize: 'all' })).rows).toHaveLength(55);
  });

  it('sheet trống → không tiêu đề, không dòng', () => {
    expect(pageSheet(sheet([]), toPageRequest())).toMatchObject({ columnCount: 0, header: null, rows: [], meta: { totalItems: 0 } });
  });
});

describe('XlsxWorkbookContentReader', () => {
  const reader = new XlsxWorkbookContentReader();

  it('AC-SUP-12.3: danh sách sheet theo thứ tự file; chọn sheet; tên lạ → sheet đầu; giá trị thô, không trả công thức', () => {
    const book = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([['Mã', 'Kg', 'Tổng'], ['RM001', 2, null]]);
    ws.C2 = { t: 'n', v: 4, f: 'B2*2' };
    XLSX.utils.book_append_sheet(book, ws, 'RM Usage');
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['x']]), '1');
    const content = new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);

    const first = reader.readSheet(content)!;
    expect(first.sheets).toEqual(['RM Usage', '1']);
    expect(first.activeSheet).toBe('RM Usage');
    expect(first.rows).toEqual([['Mã', 'Kg', 'Tổng'], ['RM001', 2, 4]]);
    expect(JSON.stringify(first)).not.toContain('B2*2');
    expect(reader.readSheet(content, '1')!.rows).toEqual([['x']]);
    expect(reader.readSheet(content, 'Không có')!.activeSheet).toBe('RM Usage');
  });

  it('vùng dữ liệu bắt đầu ở dòng 3 → firstRow 3; file không phải Excel → null', () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, { A3: { t: 's', v: 'Mã' }, B4: { t: 'n', v: 2 }, '!ref': 'A3:B4' }, 'S');
    const r = reader.readSheet(new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer))!;
    expect(r.firstRow).toBe(3);
    expect(r.rows).toEqual([['Mã', null], [null, 2]]);
    expect(reader.readSheet(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]))).toBeNull();
  });
});

describe('Download / GetImportFileContent service', () => {
  const history = new FakeImportHistory();
  const storage = new MemoryRawFileStorage();
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([['Mã NL', 'Kg'], ['RM001', 10], ['RM002', 20]]), 'Sheet1');
  const content = new Uint8Array(XLSX.write(book, { type: 'buffer', bookType: 'xlsx' }) as Buffer);
  history.batches = [batchRow({ batchId: 41, fileName: 'On Hand.xlsx' }), batchRow({ batchId: 42, fileName: 'Đã xóa.xlsx' })];
  storage.finalized.set('ONHAND/41_On Hand.xlsx', content);
  const download = new DownloadImportFileService(history, storage);
  const view = new GetImportFileContentService(history, storage, new XlsxWorkbookContentReader());

  it('AC-SUP-12.2: trả đúng nội dung và tên file gốc, kiểu xlsx', async () => {
    const f = await download.execute(41);
    expect(f).toEqual({ fileName: 'On Hand.xlsx', content, contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  });

  it('AC-SUP-12.3: nội dung sheet + đầu lần nạp (không lộ FileChecksum)', async () => {
    history.checksums.set(41, 'a'.repeat(64));
    const { content: c, meta } = await view.execute({ batchId: 41, page: toPageRequest({ pageSize: '10' }) });
    expect(c.sheets).toEqual(['Sheet1']);
    expect(c.header?.cells).toEqual(['Mã NL', 'Kg']);
    expect(c.rows).toEqual([{ rowNumber: 2, cells: ['RM001', 10] }, { rowNumber: 3, cells: ['RM002', 20] }]);
    expect(meta).toEqual({ page: 1, pageSize: 10, totalItems: 2, totalPages: 1 });
    expect(c.batch.batchId).toBe(41);
    expect(c.batch).not.toHaveProperty('fileChecksum');
    expect(c.batch).not.toHaveProperty('issueCount');
  });

  it('AC-SUP-12.5: không có lần nạp hoặc file không còn → NotFoundError (404)', async () => {
    await expect(download.execute(999)).rejects.toThrow(NotFoundError);
    await expect(download.execute(42)).rejects.toThrow('không còn trên máy chủ');
    await expect(view.execute({ batchId: 42, page: toPageRequest() })).rejects.toThrow(NotFoundError);
  });
});

describe('Content-Disposition cho tên tiếng Việt', () => {
  it('AC-SUP-12.2: filename ASCII (bỏ dấu) + filename* UTF-8; không có ký tự ngoài Latin-1 trong header', () => {
    expect(asciiFileName('Báo cáo "tồn" đầu kỳ.xlsx')).toBe('Bao cao _ton_ dau ky.xlsx');
    const h = attachmentDisposition("Đề nghị (BD)'s.xlsx");
    expect(h).toBe(`attachment; filename="De nghi (BD)'s.xlsx"; filename*=UTF-8''%C4%90%E1%BB%81%20ngh%E1%BB%8B%20%28BD%29%27s.xlsx`);
    expect(/^[\x20-\x7e]*$/.test(h)).toBe(true);
  });
});
