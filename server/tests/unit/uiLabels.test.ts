// Chốt chặn nhãn "PO chưa giao" (AC-POS-01.16, chủ dự án chốt 08/11/2026). Chỉ đổi nhãn; tên trường `poPendingKg`, cột CSDL giữ nguyên.
// Quét tĩnh bằng node:fs, không cần trình duyệt.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = path.resolve(__dirname, '../../..');

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    if (name === 'node_modules') return [];
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

const OLD_LABEL = /PO đang về|PO inbound|Inbound POs/i;

describe('AC-POS-01.16: nhãn "PO chưa giao"', () => {
  it('client/src và server/src không còn nhãn cũ "PO đang về" (VI) hay "PO inbound" (EN)', () => {
    const offenders = [...listFiles(path.join(root, 'client/src')), ...listFiles(path.join(root, 'server/src'))].filter((f) =>
      OLD_LABEL.test(readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => path.relative(root, f))).toEqual([]);
  });

  it('cột poPending ở Vị thế và Đề nghị mua có nhãn VI "PO chưa giao (kg)" và EN "Undelivered PO (kg)"', () => {
    for (const file of ['position.ts', 'purchaseRequests.ts']) {
      const src = readFileSync(path.join(root, 'client/src/i18n/messages', file), 'utf8');
      expect(src).toContain("poPending: 'PO chưa giao (kg)'");
      expect(src).toContain("poPending: 'Undelivered PO (kg)'");
    }
  });
});
