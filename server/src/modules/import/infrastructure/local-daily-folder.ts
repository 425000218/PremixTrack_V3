// Lớp 3 (infrastructure): đọc thư mục ngày `<ddmmyy>` dưới IMPORT_RAW_DIR (B2, AC-SUP-04.16 → .22). CHỈ ĐỌC: không xóa, đổi tên, ghi.
// Chống path traversal / symlink (AC-SUP-04.18): tên thư mục do server dựng từ ngày đã kiểm, `realpath` của gốc và thư mục ngày phải nằm trong gốc,
// thư mục ngày hay file là symlink thì bỏ, tên file chỉ lấy từ readdir. Lỗi hệ thống tệp → thông báo chung, không lộ đường dẫn thật (AC-SUP-04.21).
import { createHash } from 'node:crypto';
import { open, lstat, readdir, realpath } from 'node:fs/promises';
import path from 'node:path';
import { FailedDependencyError, NotFoundError } from '../../../common/errors.js';
import { hasZipSignature } from '../../../common/http/xlsx-upload.js';
import {
  classifyFolderEntry,
  dateFromFolderName,
  folderNameFromDate,
  MAX_FOLDER_DATES,
  MAX_FOLDER_ENTRIES,
  MAX_FOLDER_FILE_BYTES,
  type FolderEntryInfo,
} from '../domain/dailyFolder.js';
import type { DailyFolderContent, DailyFolderFile, DailyFolderIgnored, DailyFolderPort } from '../ports.js';

const UNREADABLE = 'Không đọc được thư mục nạp trên máy chủ';

export class LocalDailyFolder implements DailyFolderPort {
  constructor(private readonly rootDir: string) {}

  async listDates(): Promise<{ date: string; folder: string; fileCount: number }[]> {
    const root = await this.realRoot();
    let dirents;
    try {
      dirents = await readdir(root, { withFileTypes: true });
    } catch {
      throw new FailedDependencyError(UNREADABLE, 'FOLDER_UNAVAILABLE');
    }
    const days = dirents
      .filter((d) => d.isDirectory() && !d.isSymbolicLink()) // thư mục thật; ONHAND, _tmp... không có dạng ddmmyy nên bị loại ở dateFromFolderName
      .map((d) => ({ folder: d.name, date: dateFromFolderName(d.name) }))
      .filter((d): d is { folder: string; date: string } => d.date !== null)
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .slice(0, MAX_FOLDER_DATES);
    const out: { date: string; folder: string; fileCount: number }[] = [];
    for (const d of days) {
      let count = 0;
      try {
        const entries = await readdir(path.join(root, d.folder), { withFileTypes: true });
        count = entries.slice(0, MAX_FOLDER_ENTRIES).filter((e) => classifyFolderEntry({ name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory(), isSymlink: e.isSymbolicLink(), size: 1 }).ok).length;
      } catch {
        count = 0; // một thư mục lỗi quyền không làm hỏng cả danh sách
      }
      out.push({ ...d, fileCount: count });
    }
    return out;
  }

  async read(date: string): Promise<DailyFolderContent> {
    const folder = folderNameFromDate(date);
    if (folder === null) throw new NotFoundError('Không có thư mục cho ngày này');
    const root = await this.realRoot();
    const dir = path.join(root, folder);
    let st;
    try {
      st = await lstat(dir);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') throw new NotFoundError('Không có thư mục cho ngày này');
      throw new FailedDependencyError(UNREADABLE, 'FOLDER_UNAVAILABLE');
    }
    if (st.isSymbolicLink() || !st.isDirectory()) throw new NotFoundError('Không có thư mục cho ngày này');
    let realDir: string;
    try {
      realDir = await realpath(dir);
    } catch {
      throw new FailedDependencyError(UNREADABLE, 'FOLDER_UNAVAILABLE');
    }
    if (path.dirname(realDir) !== root) throw new NotFoundError('Không có thư mục cho ngày này'); // phải là con trực tiếp của gốc

    let dirents;
    try {
      dirents = (await readdir(realDir, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    } catch {
      throw new FailedDependencyError(UNREADABLE, 'FOLDER_UNAVAILABLE');
    }
    const files: DailyFolderFile[] = [];
    const ignored: DailyFolderIgnored[] = [];
    for (const [i, e] of dirents.entries()) {
      if (i >= MAX_FOLDER_ENTRIES) {
        ignored.push({ name: e.name, reason: 'tooMany' });
        continue;
      }
      const info: FolderEntryInfo = { name: e.name, isFile: e.isFile(), isDirectory: e.isDirectory(), isSymlink: e.isSymbolicLink(), size: 0 };
      if (info.isFile) {
        try {
          info.size = (await lstat(path.join(realDir, e.name))).size;
        } catch {
          ignored.push({ name: e.name, reason: 'notXlsx' });
          continue;
        }
      }
      const verdict = classifyFolderEntry(info);
      if (!verdict.ok) {
        ignored.push({ name: e.name, reason: verdict.reason });
        continue;
      }
      const content = await this.readCapped(path.join(realDir, e.name));
      if (content === 'tooLarge') ignored.push({ name: e.name, reason: 'tooLarge' });
      else if (content === null || !hasZipSignature(content)) ignored.push({ name: e.name, reason: 'notExcel' });
      else files.push({ type: verdict.type, fileName: e.name, size: content.byteLength, sha256: createHash('sha256').update(content).digest('hex'), content });
    }
    return { files, ignored };
  }

  private async realRoot(): Promise<string> {
    try {
      return await realpath(this.rootDir);
    } catch {
      throw new FailedDependencyError(UNREADABLE, 'FOLDER_UNAVAILABLE');
    }
  }

  /** Đọc tối đa 20 MB + 1 byte: file lớn lên giữa lúc kiểm và đọc cũng bị chặn. */
  private async readCapped(file: string): Promise<Uint8Array | 'tooLarge' | null> {
    let handle;
    try {
      handle = await open(file, 'r');
      const buf = Buffer.alloc(MAX_FOLDER_FILE_BYTES + 1);
      const { bytesRead } = await handle.read(buf, 0, buf.length, 0);
      return bytesRead > MAX_FOLDER_FILE_BYTES ? 'tooLarge' : new Uint8Array(buf.subarray(0, bytesRead));
    } catch {
      return null;
    } finally {
      await handle?.close();
    }
  }
}
