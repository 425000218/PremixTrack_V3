// Lớp 3: ghi ảnh "Chụp lịch" ra đĩa: <SNAPSHOT_EXPORT_DIR>/<dd-mm-yyyy>/<tên>.png (AC-DEL-02.11; theo LocalSnapshotImageStore của bản FE).
// Trùng tên thì thử -2, -3… với cờ 'wx' (không ghi đè, không đua giữa hai lần lưu cùng lúc). Chống path traversal hai lớp: Service chỉ đưa
// tên đã làm sạch; ở đây kiểm lại dayFolder, baseName đúng mẫu và đường dẫn cuối nằm TRONG thư mục gốc, sai thì ném lỗi, không ghi.
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { SnapshotImageStore } from '../ports.js';

const DAY_FOLDER = /^\d{2}-\d{2}-\d{4}$/;
const BASE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;
/** Tối đa số bản trùng tên trong một ngày; quá thì báo lỗi thay vì lặp mãi. */
const MAX_COPIES = 100;

export class LocalSnapshotImageStore implements SnapshotImageStore {
  private readonly root: string;

  constructor(rootDir: string) {
    this.root = path.resolve(rootDir);
  }

  async save(dayFolder: string, baseName: string, png: Uint8Array): Promise<string> {
    if (!DAY_FOLDER.test(dayFolder) || !BASE_NAME.test(baseName) || baseName.includes('..')) throw new Error('Tên thư mục hoặc tên file không hợp lệ');
    const dir = path.join(this.root, dayFolder);
    if (!isInside(this.root, dir)) throw new Error('Đường dẫn ngoài thư mục gốc');
    await mkdir(dir, { recursive: true });
    for (let i = 1; i <= MAX_COPIES; i++) {
      const fileName = `${i === 1 ? baseName : `${baseName}-${i}`}.png`;
      const file = path.join(dir, fileName);
      if (!isInside(this.root, file)) throw new Error('Đường dẫn ngoài thư mục gốc');
      try {
        await writeFile(file, png, { flag: 'wx' });
        return fileName;
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
      }
    }
    throw new Error('Quá nhiều ảnh trùng tên trong ngày');
  }
}

/** `child` nằm trong `root` (không phải chính root, không đi ra ngoài bằng ..). */
export function isInside(root: string, child: string): boolean {
  const rel = path.relative(root, child);
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}
