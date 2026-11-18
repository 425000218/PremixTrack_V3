// B2 lớp hạ tầng + domain: LocalDailyFolder đọc thư mục TẠM THẬT (os.tmpdir, không đụng IMPORT_RAW_DIR thật, BR-30).
// Trọng tâm bảo mật (AC-SUP-04.18 → .22): không thoát khỏi gốc, bỏ symlink, chỉ file thường .xlsx ≤ 20 MB, chỉ đọc.
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { FailedDependencyError, NotFoundError } from '../../src/common/errors.js';
import {
  classifyFolderEntry,
  dateFromFolderName,
  folderNameFromDate,
  MAX_FOLDER_DATES,
  MAX_FOLDER_ENTRIES,
  MAX_FOLDER_FILE_BYTES,
} from '../../src/modules/import/domain/dailyFolder.js';
import { LocalDailyFolder } from '../../src/modules/import/infrastructure/local-daily-folder.js';
import { SET_FILE_NAMES, validSetFiles } from '../support/dailySetWorkbooks.js';

const base = mkdtempSync(path.join(os.tmpdir(), 'pt-folder-'));
let root = '';
let outside = '';
let n = 0;
afterAll(() => rmSync(base, { recursive: true, force: true }));
beforeEach(() => {
  n += 1;
  root = path.join(base, `root${n}`);
  outside = path.join(base, `outside${n}`);
  mkdirSync(root, { recursive: true });
  mkdirSync(outside, { recursive: true });
});

const SET = validSetFiles();
const put = (dir: string, name: string, content: Uint8Array | string = SET[0].content) => {
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, name), content);
};
const putSet = (dir: string) => SET.forEach((f) => put(dir, f.fileName, f.content));
const day = (folder: string) => path.join(root, folder);
const snapshot = (dir: string): string[] =>
  readdirSync(dir, { recursive: true }).map((p) => {
    const s = statSync(path.join(dir, String(p)));
    return `${String(p)}|${s.isDirectory() ? 'd' : s.size}|${s.mtimeMs}`;
  }).sort();
/** Tạo symlink/junction; môi trường không cho (Windows không quyền) → null để ca test tự bỏ phần đó. */
function link(target: string, at: string, type: 'dir' | 'file'): boolean {
  try {
    symlinkSync(target, at, type === 'dir' ? 'junction' : 'file');
    return true;
  } catch {
    return false;
  }
}

describe('AC-SUP-04.16, .18: tên thư mục do server dựng từ ngày', () => {
  it('AC-SUP-04.16: YYYY-MM-DD ↔ ddmmyy, năm 20yy, chỉ ngày đúng lịch', () => {
    expect(folderNameFromDate('2026-11-17')).toBe('171126');
    expect(dateFromFolderName('171126')).toBe('2026-11-17');
    expect(folderNameFromDate('2024-02-29')).toBe('290224');
    for (const bad of ['2026-02-30', '2026-13-01', '17/11/2026', '2026-11-17/..', '../2026-11-17', '', '20261117', '2026-1-17']) expect(folderNameFromDate(bad), bad).toBeNull();
    for (const bad of ['ONHAND', '_tmp', '1711', '17112', '1711266', '311126', '171326', '17-11-26', '..', 'MASTER', '17112a']) expect(dateFromFolderName(bad), bad).toBeNull();
  });

  it('AC-SUP-04.18: mọi tên thư mục server dựng ra đều là đúng 6 chữ số (không thể chứa .. hay dấu gạch)', () => {
    for (const d of ['2026-11-17', '2026-01-01', '2030-12-31']) expect(folderNameFromDate(d)).toMatch(/^\d{6}$/);
  });
});

describe('AC-SUP-04.16, .22: danh sách ngày', () => {
  it('AC-SUP-04.22: chỉ thư mục ddmmyy hợp lệ; ONHAND, _tmp, MASTER, file lẻ, tên lạ không bao giờ xuất hiện; mới nhất trước', async () => {
    for (const d of ['171126', '161126', '011026', '311225']) mkdirSync(day(d));
    for (const d of ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'MASTER', 'FORECAST', '_tmp', '3113026', '321126', 'abc', '1711', 'inbox']) mkdirSync(day(d));
    writeFileSync(day('181126'), 'file lẻ tên giống thư mục ngày');
    putSet(day('171126'));
    put(day('161126'), 'ghi chu.txt', 'x');
    const list = await new LocalDailyFolder(root).listDates();
    expect(list).toEqual([
      { date: '2026-11-17', folder: '171126', fileCount: 5 },
      { date: '2026-11-16', folder: '161126', fileCount: 0 },
      { date: '2026-10-01', folder: '011026', fileCount: 0 },
      { date: '2025-12-31', folder: '311225', fileCount: 0 },
    ]);
  });

  it('AC-SUP-04.16: tối đa 60 ngày mới nhất', async () => {
    for (let i = 1; i <= 28; i += 1) for (const m of ['01', '02', '03']) mkdirSync(day(`${String(i).padStart(2, '0')}${m}26`));
    const list = await new LocalDailyFolder(root).listDates();
    expect(list).toHaveLength(MAX_FOLDER_DATES);
    expect(list[0].date).toBe('2026-03-28');
  });

  it('AC-SUP-04.22: thư mục ngày là symlink/junction không có trong danh sách', async () => {
    putSet(path.join(outside, 'x'));
    if (!link(path.join(outside, 'x'), day('171126'), 'dir')) return; // không tạo được liên kết: bỏ ca này
    expect(await new LocalDailyFolder(root).listDates()).toEqual([]);
  });

  it('AC-SUP-04.20: gốc không tồn tại → 424 FOLDER_UNAVAILABLE thông báo chung, không lộ đường dẫn', async () => {
    const err = (await new LocalDailyFolder(path.join(base, 'khong-co')).listDates().catch((e: unknown) => e)) as Error;
    expect(err).toBeInstanceOf(FailedDependencyError);
    expect(err.message).not.toContain(base);
    expect(err.message).toBe('Không đọc được thư mục nạp trên máy chủ');
  });
});

describe('AC-SUP-04.18: không thoát khỏi gốc', () => {
  it('AC-SUP-04.18: thư mục ngày là symlink/junction trỏ ra ngoài → 404, không đọc file ngoài gốc', async () => {
    putSet(path.join(outside, 'bi-mat'));
    if (!link(path.join(outside, 'bi-mat'), day('171126'), 'dir')) return;
    await expect(new LocalDailyFolder(root).read('2026-11-17')).rejects.toBeInstanceOf(NotFoundError);
  });

  it('AC-SUP-04.18: file symlink trong thư mục ngày bị bỏ qua (ignored: symlink), không đọc nội dung đích', async () => {
    put(outside, SET_FILE_NAMES.onHand, SET[0].content);
    put(day('171126'), SET_FILE_NAMES.movement, SET[1].content);
    if (!link(path.join(outside, SET_FILE_NAMES.onHand), path.join(day('171126'), SET_FILE_NAMES.onHand), 'file')) return;
    const c = await new LocalDailyFolder(root).read('2026-11-17');
    expect(c.files.map((f) => f.type)).toEqual(['MOVEMENT']);
    expect(c.ignored).toEqual([{ name: SET_FILE_NAMES.onHand, reason: 'symlink' }]);
  });

  it('AC-SUP-04.18: không đệ quy: file trong thư mục con không được đọc, thư mục con nêu trong ignored', async () => {
    putSet(path.join(day('171126'), 'cu'));
    put(day('171126'), SET_FILE_NAMES.onHand, SET[0].content);
    const c = await new LocalDailyFolder(root).read('2026-11-17');
    expect(c.files.map((f) => f.type)).toEqual(['ONHAND']);
    expect(c.ignored).toEqual([{ name: 'cu', reason: 'subfolder' }]);
  });

  it('AC-SUP-04.18: ngày không đúng dạng không bao giờ thành đường dẫn: đọc "..", đường dẫn tuyệt đối → 404', async () => {
    for (const bad of ['..', '../x', '2026-11-17/../..', `/etc`, 'C:\\Windows', '']) {
      await expect(new LocalDailyFolder(root).read(bad), bad).rejects.toBeInstanceOf(NotFoundError);
    }
  });
});

describe('AC-SUP-04.19, .20: chỉ nhận file hợp lệ', () => {
  it('AC-SUP-04.16: bộ 5 file đủ → 5 file đúng loại, sha256 đúng, nội dung đúng từng byte, tên file giữ nguyên', async () => {
    putSet(day('061026'));
    const c = await new LocalDailyFolder(root).read('2026-10-06');
    expect(c.files.map((f) => f.type).sort()).toEqual(['MOVEMENT', 'ONHAND', 'POR', 'PO_PENDING', 'TRANSFER']);
    expect(c.ignored).toEqual([]);
    for (const f of c.files) {
      const src = SET.find((s) => s.fileName === f.fileName)!;
      expect(Buffer.from(f.content).equals(Buffer.from(src.content))).toBe(true);
      expect(f.sha256).toBe(createHash('sha256').update(src.content).digest('hex'));
      expect(f.size).toBe(src.content.byteLength);
    }
  });

  it('AC-SUP-04.19: file lạ, ~$ khóa của Excel, .xls, .csv, tên không nhận diện loại → bỏ qua kèm lý do; file hợp lệ vẫn nhận', async () => {
    const d = day('061026');
    put(d, SET_FILE_NAMES.onHand, SET[0].content);
    put(d, '~$On Hand (Cut off 06h 061026).xlsx', 'khoa');
    put(d, 'On Hand (Cut off 06h 061026).xls', 'x');
    put(d, 'du-lieu.csv', 'a,b');
    put(d, 'Bao cao tuan.xlsx', SET[0].content);
    const c = await new LocalDailyFolder(root).read('2026-10-06');
    expect(c.files.map((f) => f.fileName)).toEqual([SET_FILE_NAMES.onHand]);
    expect(Object.fromEntries(c.ignored.map((i) => [i.name, i.reason]))).toEqual({
      '~$On Hand (Cut off 06h 061026).xlsx': 'tempFile',
      'On Hand (Cut off 06h 061026).xls': 'notXlsx',
      'du-lieu.csv': 'notXlsx',
      'Bao cao tuan.xlsx': 'unknownType',
    });
  });

  it('AC-SUP-04.19: tên .xlsx nhưng nội dung không phải ZIP → notExcel; file rỗng → empty', async () => {
    const d = day('061026');
    put(d, SET_FILE_NAMES.onHand, 'khong phai zip, chi la chu');
    put(d, SET_FILE_NAMES.movement, new Uint8Array());
    const c = await new LocalDailyFolder(root).read('2026-10-06');
    expect(c.files).toEqual([]);
    expect(Object.fromEntries(c.ignored.map((i) => [i.name, i.reason]))).toEqual({ [SET_FILE_NAMES.onHand]: 'notExcel', [SET_FILE_NAMES.movement]: 'empty' });
  });

  it('AC-SUP-04.19: file lớn hơn 20 MB → tooLarge (không đọc vào bộ nhớ làm file hợp lệ); đúng 20 MB vẫn qua bước kích thước', async () => {
    const d = day('061026');
    const big = Buffer.alloc(MAX_FOLDER_FILE_BYTES + 1);
    big.set([0x50, 0x4b, 0x03, 0x04]);
    put(d, SET_FILE_NAMES.onHand, big);
    const exact = Buffer.alloc(MAX_FOLDER_FILE_BYTES);
    exact.set([0x50, 0x4b, 0x03, 0x04]);
    put(d, SET_FILE_NAMES.movement, exact);
    const c = await new LocalDailyFolder(root).read('2026-10-06');
    expect(c.ignored).toEqual([{ name: SET_FILE_NAMES.onHand, reason: 'tooLarge' }]);
    expect(c.files.map((f) => f.type)).toEqual(['MOVEMENT']);
  });

  it('AC-SUP-04.19: hai file cùng loại đều được trả (bộ phân tích báo lỗi, không chọn ngầm); chỉ xét tối đa 20 mục', async () => {
    const d = day('061026');
    put(d, SET_FILE_NAMES.onHand, SET[0].content);
    put(d, 'On Hand (Cut off 06h 061026) (1).xlsx', SET[0].content);
    for (let i = 0; i < MAX_FOLDER_ENTRIES; i += 1) put(d, `z-rac-${String(i).padStart(2, '0')}.txt`, 'x');
    const c = await new LocalDailyFolder(root).read('2026-10-06');
    expect(c.files.filter((f) => f.type === 'ONHAND')).toHaveLength(2);
    expect(c.ignored.filter((i) => i.reason === 'tooMany').length).toBeGreaterThan(0);
  });

  it('AC-SUP-04.20: chưa có thư mục của ngày → 404; thư mục rỗng → 200 không file; gốc không tồn tại → 424 FOLDER_UNAVAILABLE', async () => {
    await expect(new LocalDailyFolder(root).read('2026-10-06')).rejects.toBeInstanceOf(NotFoundError);
    mkdirSync(day('061026'));
    expect(await new LocalDailyFolder(root).read('2026-10-06')).toEqual({ files: [], ignored: [] });
    await expect(new LocalDailyFolder(path.join(base, 'khong-co')).read('2026-10-06')).rejects.toBeInstanceOf(FailedDependencyError);
  });

  it('AC-SUP-04.19: domain classifyFolderEntry: thứ tự kiểm symlink → thư mục → ~$ → đuôi → loại → rỗng → cỡ', () => {
    const e = (over: object) => classifyFolderEntry({ name: SET_FILE_NAMES.onHand, isFile: true, isDirectory: false, isSymlink: false, size: 10, ...over });
    expect(e({})).toEqual({ ok: true, type: 'ONHAND' });
    expect(e({ isSymlink: true })).toEqual({ ok: false, reason: 'symlink' });
    expect(e({ isFile: false, isDirectory: true })).toEqual({ ok: false, reason: 'subfolder' });
    expect(e({ isFile: false })).toEqual({ ok: false, reason: 'notXlsx' }); // socket, thiết bị…
    expect(e({ size: 0 })).toEqual({ ok: false, reason: 'empty' });
    expect(e({ size: MAX_FOLDER_FILE_BYTES + 1 })).toEqual({ ok: false, reason: 'tooLarge' });
    expect(e({ size: MAX_FOLDER_FILE_BYTES })).toEqual({ ok: true, type: 'ONHAND' });
  });
});

describe('AC-SUP-04.22: chỉ đọc', () => {
  it('AC-SUP-04.22: đọc danh sách và đọc thư mục ngày nhiều lần không đổi gì: tên, cỡ, thời gian sửa của mọi mục đều giữ nguyên', async () => {
    putSet(day('061026'));
    put(day('061026'), 'ghi-chu.txt', 'x');
    mkdirSync(day('ONHAND'));
    put(day('ONHAND'), '1_file-goc.xlsx', SET[0].content);
    utimesSync(path.join(day('061026'), SET_FILE_NAMES.onHand), new Date(2026, 0, 1), new Date(2026, 0, 1));
    const before = snapshot(root);
    const folder = new LocalDailyFolder(root);
    await folder.listDates();
    await folder.read('2026-10-06');
    await folder.read('2026-10-06');
    expect(snapshot(root)).toEqual(before);
  });

  it('AC-SUP-04.22: thư mục lưu file gốc (ONHAND, _tmp, MASTER…) không đọc được bằng đường này: không có ngày nào dẫn tới chúng', async () => {
    for (const d of ['ONHAND', '_tmp', 'MASTER']) put(day(d), '1_x.xlsx', SET[0].content);
    expect(await new LocalDailyFolder(root).listDates()).toEqual([]);
    for (let i = 0; i < 400; i += 1) {
      const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      await expect(new LocalDailyFolder(root).read(date)).rejects.toBeInstanceOf(NotFoundError); // mọi ngày hợp lệ: chỉ ra thư mục ddmmyy, không bao giờ ra tên loại
    }
  });
});
