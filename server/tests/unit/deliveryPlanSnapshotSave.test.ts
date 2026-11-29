// Lưu ảnh "Chụp lịch" vào thư mục máy chủ (US-DEL-02, AC-DEL-02.11): domain đặt tên (snapshotExport.ts), bộ lưu đĩa (local-snapshot-image-store.ts,
// ghi vào thư mục tạm của test rồi xóa), service (kiểm nhãn, Thứ 2, PNG, cỡ; 409 khi tắt; 424 khi ghi lỗi). Đáp án tính tay ghi cạnh ca.
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ConflictError, FailedDependencyError, PayloadTooLargeError, ValidationError } from '../../src/common/errors.js';
import { AppClock } from '../../src/common/time/app-clock.js';
import { fileSafe, isAcceptableLabel, isPng, MAX_SNAPSHOT_BYTES, snapshotBaseName, snapshotDayFolder } from '../../src/modules/delivery-plan/domain/snapshotExport.js';
import { isInside, LocalSnapshotImageStore } from '../../src/modules/delivery-plan/infrastructure/local-snapshot-image-store.js';
import type { SnapshotImageStore } from '../../src/modules/delivery-plan/ports.js';
import { SaveSnapshotImageService } from '../../src/modules/delivery-plan/services/save-snapshot-image.service.js';
import { FakeClock } from '../support/authFakes.js';

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
// 2026-11-29T03:00Z = 10:00 29/11 giờ Việt Nam
const clock = new FakeClock(Date.parse('2026-11-29T03:00:00Z')) as unknown as AppClock;

describe('AC-DEL-02.11: đặt tên ảnh lưu ở máy chủ (domain/snapshotExport.ts)', () => {
  it('AC-DEL-02.11: tên lich-giao-<nhãn sạch>-<yyyyMMdd>, thư mục dd-mm-yyyy', () => {
    expect(snapshotBaseName('VL00007', '2026-11-23')).toBe('lich-giao-VL00007-20261123');
    expect(snapshotBaseName('Khoáng vi lượng', '2026-11-23')).toBe('lich-giao-Khoang_vi_luong-20261123');
    expect(snapshotDayFolder('2026-11-29')).toBe('29-11-2026');
    expect(fileSafe('Đường')).toBe('Duong');
  });

  it('AC-DEL-02.11: nhãn độc hại bị từ chối (không tự sửa): / \\ .. ký tự điều khiển, ký tự cấm Windows, rỗng, > 60', () => {
    for (const ok of ['VL00007', 'HG-S1-Vitamin', 'Khoáng', 'tat-ca', 'NL 01.A_b']) expect(isAcceptableLabel(ok), ok).toBe(true);
    for (const bad of ['../etc', '..', 'a/b', 'a\\b', 'C:x', 'a*b', 'a?b', 'a"b', 'a<b', 'a>b', 'a|b', 'a\u0000b', 'a\nb', '', '   ', 'x'.repeat(61)]) {
      expect(isAcceptableLabel(bad), JSON.stringify(bad)).toBe(false);
    }
  });

  it('AC-DEL-02.11: chỉ nhận nội dung có chữ ký PNG đủ 8 byte', () => {
    expect(isPng(PNG)).toBe(true);
    expect(isPng(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBe(false); // thiếu byte
    expect(isPng(new TextEncoder().encode('<svg onload=alert(1)>'))).toBe(false);
    expect(isPng(new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0, 0]))).toBe(false); // ZIP
    expect(MAX_SNAPSHOT_BYTES).toBe(8 * 1024 * 1024);
  });
});

describe('AC-DEL-02.11: bộ lưu đĩa (thư mục tạm của test)', () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(path.join(os.tmpdir(), 'pt-snap-'));
  });
  afterAll(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('AC-DEL-02.11: ghi vào <gốc>/<dd-mm-yyyy>/<tên>.png; trùng tên thêm -2, không ghi đè', async () => {
    const store = new LocalSnapshotImageStore(root);
    expect(await store.save('29-11-2026', 'lich-giao-S1-20261123', PNG)).toBe('lich-giao-S1-20261123.png');
    expect(await store.save('29-11-2026', 'lich-giao-S1-20261123', new Uint8Array([...PNG, 9]))).toBe('lich-giao-S1-20261123-2.png');
    expect((await readdir(path.join(root, '29-11-2026'))).sort()).toEqual(['lich-giao-S1-20261123-2.png', 'lich-giao-S1-20261123.png']);
    expect([...(await readFile(path.join(root, '29-11-2026', 'lich-giao-S1-20261123.png')))]).toEqual([...PNG]); // bản đầu giữ nguyên
  });

  it('AC-DEL-02.11: lớp hai chống path traversal: thư mục ngày, tên sai mẫu → ném lỗi, không tạo file ngoài gốc', async () => {
    const store = new LocalSnapshotImageStore(root);
    for (const [day, name] of [
      ['..', 'x'],
      ['29-11-2026/..', 'x'],
      ['29-11-2026', '../x'],
      ['29-11-2026', '..'],
      ['29-11-2026', 'a/b'],
      ['29-11-2026', 'a\\b'],
      ['29-11-2026', '.hidden'],
    ]) {
      await expect(store.save(day, name, PNG), `${day} ${name}`).rejects.toThrow();
    }
    expect(await readdir(path.dirname(root)).then((all) => all.includes('x.png'))).toBe(false);
    expect(isInside(root, path.join(root, '29-11-2026', 'a.png'))).toBe(true);
    expect(isInside(root, path.join(root, '..', 'a.png'))).toBe(false);
    expect(isInside(root, root)).toBe(false);
  });
});

class MemoryStore implements SnapshotImageStore {
  saved: { dayFolder: string; baseName: string; size: number }[] = [];
  async save(dayFolder: string, baseName: string, png: Uint8Array): Promise<string> {
    this.saved.push({ dayFolder, baseName, size: png.length });
    return `${baseName}.png`;
  }
}

describe('AC-DEL-02.11: SaveSnapshotImageService', () => {
  it('AC-DEL-02.11: lưu, trả đường dẫn TƯƠNG ĐỐI theo "hôm nay" của AppClock (G9)', async () => {
    const store = new MemoryStore();
    const res = await new SaveSnapshotImageService(store, clock).execute({ label: ' VL00007 ', weekStart: '2026-11-23', content: PNG });
    expect(res).toEqual({ folder: '29-11-2026', fileName: 'lich-giao-VL00007-20261123.png', path: '29-11-2026/lich-giao-VL00007-20261123.png' });
    expect(store.saved).toEqual([{ dayFolder: '29-11-2026', baseName: 'lich-giao-VL00007-20261123', size: PNG.length }]);
  });

  it('AC-DEL-02.11: nhãn độc hại, ngày không phải Thứ 2, không phải PNG → 400 và không gọi bộ lưu', async () => {
    const store = new MemoryStore();
    const svc = new SaveSnapshotImageService(store, clock);
    await expect(svc.execute({ label: '../../etc/passwd', weekStart: '2026-11-23', content: PNG })).rejects.toBeInstanceOf(ValidationError);
    await expect(svc.execute({ label: 'S1', weekStart: '2026-11-24', content: PNG })).rejects.toBeInstanceOf(ValidationError); // Thứ 3
    await expect(svc.execute({ label: 'S1', weekStart: '2026-11-23', content: new TextEncoder().encode('GIF89a....') })).rejects.toBeInstanceOf(ValidationError);
    const big = new Uint8Array(MAX_SNAPSHOT_BYTES + 1);
    big.set(PNG);
    await expect(svc.execute({ label: 'S1', weekStart: '2026-11-23', content: big })).rejects.toBeInstanceOf(PayloadTooLargeError);
    expect(store.saved).toEqual([]);
  });

  it('AC-DEL-02.11: SNAPSHOT_EXPORT_DIR trống → 409; ghi đĩa lỗi → 424 FOLDER_UNAVAILABLE, thông báo không lộ đường dẫn', async () => {
    await expect(new SaveSnapshotImageService(null, clock).execute({ label: 'S1', weekStart: '2026-11-23', content: PNG })).rejects.toBeInstanceOf(ConflictError);
    const broken: SnapshotImageStore = {
      save: async () => {
        throw Object.assign(new Error('EACCES: permission denied, open /srv/secret/path'), { code: 'EACCES' });
      },
    };
    const err = await new SaveSnapshotImageService(broken, clock).execute({ label: 'S1', weekStart: '2026-11-23', content: PNG }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(FailedDependencyError);
    expect((err as FailedDependencyError).code).toBe('FOLDER_UNAVAILABLE');
    expect((err as Error).message).not.toMatch(/srv|EACCES|\//);
  });
});
