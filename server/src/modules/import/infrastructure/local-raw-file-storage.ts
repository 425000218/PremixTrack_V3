// Lớp 3: lưu file gốc của lần nạp ra đĩa (plan TASK-B04 F9): <IMPORT_RAW_DIR>/<BatchType>/<SHA-256>.xlsx.
// Khác FE (tên <BatchID>_<tên file>): đặt tên theo nội dung nên lưu được TRƯỚC khi có BatchID, không phải ghi file giữa
// transaction của SP. Ghi lỗi → lần nạp dừng trước khi gọi SP. SP lỗi sau đó → file thừa vô hại, nạp lại cùng nội
// dung dùng lại đúng file này. sys_Import_Batch.FileChecksum chỉ ra file của từng lần nạp.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { BatchType, RawFileStorage } from '../ports.js';

const SHA256_HEX = /^[0-9a-f]{64}$/;

export class LocalRawFileStorage implements RawFileStorage {
  constructor(private readonly rootDir: string) {}

  async save(batchType: BatchType, checksum: string, content: Uint8Array): Promise<void> {
    // Tên file chỉ gồm chữ số hex do server tự tính: không có đường dẫn lạ từ client.
    if (!SHA256_HEX.test(checksum)) throw new Error('Checksum không hợp lệ');
    const dir = path.resolve(this.rootDir, batchType);
    await mkdir(dir, { recursive: true });
    try {
      await writeFile(path.join(dir, `${checksum}.xlsx`), content, { flag: 'wx' });
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; // cùng nội dung đã lưu từ lần trước
    }
  }
}
