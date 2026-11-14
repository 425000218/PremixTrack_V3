// Lớp 3: lưu và đọc file gốc của lần nạp trên đĩa (US-SUP-12; quyết định 14/11/2026 thay plan TASK-B04 F9).
//
// Tên file cuối cùng giống bản FE (TASK-046): <IMPORT_RAW_DIR>/<BatchType>/<BatchID>_<tên file gốc đã làm sạch>.
// V3 khác FE ở chỗ transaction nằm TRONG stored procedure, nên không thể "ghi file rồi mới commit" như FE. Vì vậy hai bước:
//   1. Trước khi gọi SP: lưu tạm <BatchType>/_tmp/<SHA-256>.xlsx (flag wx; cùng nội dung đã có thì dùng lại). Ghi lỗi → lần nạp
//      dừng trước khi đụng CSDL. SP lỗi sau đó → file tạm thừa, vô hại; nạp lại cùng nội dung dùng lại đúng file này.
//   2. Sau khi SP trả BatchID: đổi tên file tạm sang tên cuối. File tạm đã bị lần nạp khác (cùng nội dung, chạy song song) lấy
//      mất → ghi lại từ nội dung đang có trong bộ nhớ. Bước này lỗi thì Service chỉ ghi log cảnh báo (dữ liệu đã commit).
// Đọc (tải lại, xem nội dung): tìm tên cuối; không có thì tìm _tmp/<checksum>.xlsx, rồi <checksum>.xlsx (file nạp TRƯỚC thay đổi
// này, đặt tên theo SHA-256). Mọi đường dẫn do server tự dựng từ dữ liệu lần nạp; tên file qua safeFileName và kiểm lại nằm trong
// thư mục của loại file (chống path traversal).
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { BATCH_TYPES, type BatchType, type RawFileStorage, type StoredFileRef } from '../ports.js';

const SHA256_HEX = /^[0-9a-f]{64}$/;
export const TEMP_DIR = '_tmp';

/** Giữ chữ (mọi ngôn ngữ), số, dấu cách, . _ - ( ); bỏ đường dẫn và ký tự lạ (chép từ bản FE, TASK-046). */
export function safeFileName(fileName: string): string {
  const base = path.basename(fileName.replace(/\\/g, '/'));
  const cleaned = base.replace(/[^\p{L}\p{N} ._()-]/gu, '_').replace(/^\.+/, '').trim();
  return (cleaned || 'file').slice(0, 150);
}

/** Tên file cuối cùng của một lần nạp: <BatchID>_<tên đã làm sạch>. */
export function storedFileName(batchId: number, fileName: string): string {
  if (!Number.isSafeInteger(batchId) || batchId <= 0) throw new Error('BatchID không hợp lệ');
  return `${batchId}_${safeFileName(fileName)}`;
}

const errCode = (err: unknown) => (err as NodeJS.ErrnoException).code;

export class LocalRawFileStorage implements RawFileStorage {
  constructor(private readonly rootDir: string) {}

  async saveTemp(batchType: BatchType, checksum: string, content: Uint8Array): Promise<void> {
    const file = this.tempPath(batchType, checksum);
    await mkdir(path.dirname(file), { recursive: true });
    try {
      await writeFile(file, content, { flag: 'wx' });
    } catch (err) {
      if (errCode(err) !== 'EEXIST') throw err; // cùng nội dung đã lưu tạm từ lần trước
    }
  }

  async finalize(batchType: BatchType, checksum: string, batchId: number, fileName: string, content: Uint8Array): Promise<string> {
    const target = this.finalPath(batchType, batchId, fileName);
    try {
      await rename(this.tempPath(batchType, checksum), target);
    } catch (err) {
      if (errCode(err) !== 'ENOENT') throw err;
      // File tạm đã được dùng cho lần nạp khác cùng nội dung: ghi bản riêng từ nội dung trong bộ nhớ.
      await writeFile(target, content, { flag: 'wx' });
    }
    return path.relative(this.rootDir, target);
  }

  async read(ref: StoredFileRef): Promise<Uint8Array | null> {
    for (const file of this.candidates(ref)) {
      try {
        return new Uint8Array(await readFile(file));
      } catch (err) {
        if (errCode(err) !== 'ENOENT' && errCode(err) !== 'ENOTDIR') throw err;
      }
    }
    return null;
  }

  /** Các chỗ có thể có file của một lần nạp, theo thứ tự ưu tiên (tên mới → tạm → tên SHA-256 cũ). */
  candidates(ref: StoredFileRef): string[] {
    const list = [this.finalPath(ref.batchType, ref.batchId, ref.fileName)];
    const checksum = ref.fileChecksum?.trim().toLowerCase();
    if (checksum && SHA256_HEX.test(checksum)) {
      list.push(this.tempPath(ref.batchType, checksum), path.join(this.typeDir(ref.batchType), `${checksum}.xlsx`));
    }
    return list;
  }

  private typeDir(batchType: BatchType): string {
    if (!(BATCH_TYPES as readonly string[]).includes(batchType)) throw new Error('Loại lần nạp không hợp lệ');
    return path.resolve(this.rootDir, batchType);
  }

  private tempPath(batchType: BatchType, checksum: string): string {
    // Tên file chỉ gồm chữ số hex do server tự tính: không có đường dẫn lạ từ client.
    if (!SHA256_HEX.test(checksum)) throw new Error('Checksum không hợp lệ');
    return path.join(this.typeDir(batchType), TEMP_DIR, `${checksum}.xlsx`);
  }

  private finalPath(batchType: BatchType, batchId: number, fileName: string): string {
    const dir = this.typeDir(batchType);
    const file = path.resolve(dir, storedFileName(batchId, fileName));
    // safeFileName đã bỏ mọi dấu phân cách; kiểm lại cho chắc file nằm ngay trong thư mục của loại.
    if (path.dirname(file) !== dir) throw new Error('Tên file không hợp lệ');
    return file;
  }
}
