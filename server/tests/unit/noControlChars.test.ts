// Chốt chặn tĩnh: mã nguồn văn bản không chứa ký tự điều khiển ẩn (backspace 0x08 …).
// Lý do (26/11/2026): bốn ca test có regex `\bWORD\b` bị ghi thành ký tự backspace thật (chèn mã bằng script, `\b` trong chuỗi JS
// là ký tự xóa lùi), regex vẫn chạy nhưng không bao giờ khớp nên test luôn qua. Quét file git theo dõi dạng văn bản ở server, client,
// database, docs; cho phép tab, xuống dòng (LF, CR).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(__dirname, '../../..');
const TEXT = /\.(ts|tsx|js|mjs|cjs|json|sql|md|css|html|ya?ml|ps1)$/i;
// Ký tự điều khiển C0 trừ tab (0x09), LF (0x0A), CR (0x0D).
// eslint-disable-next-line no-control-regex
const CONTROL = /[\x00-\x08\x0B\x0C\x0E-\x1F]/;

describe('không có ký tự điều khiển ẩn trong mã nguồn', () => {
  it('file văn bản git theo dõi không chứa backspace hay ký tự C0 khác (trừ tab, xuống dòng)', () => {
    const files = execFileSync('git', ['ls-files', 'server', 'client', 'database', 'docs', '.agent', '.claude/skills'], { cwd: repoRoot, encoding: 'utf8' })
      .split('\n')
      .filter((f) => TEXT.test(f));
    expect(files.length).toBeGreaterThan(100);
    const bad = files.filter((f) => CONTROL.test(readFileSync(path.join(repoRoot, f), 'utf8')));
    expect(bad).toEqual([]);
  });
});
