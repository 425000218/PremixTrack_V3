// AC-VIE-01.16 (03/12/2026): khung cuộn phải có `position` (`relative`). Không có thì phần tử absolute bên trong (chữ ẩn `sr-only`) lấy khối chứa là
// <main>, không bị khung cắt và kéo dài vùng cuộn của trang thành khoảng trống. Quét mã nguồn dạng văn bản (CI server không cài thư viện client).
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
/** Các chuỗi chữ (nháy đơn, kép, backtick) trên một dòng có chứa `needle`. */
const classStrings = (source: string, needle: string) =>
  source.split('\n').flatMap((line) => [...line.matchAll(/"[^"]*"|'[^']*'|`[^`]*`/g)].map((m) => m[0]).filter((s) => s.includes(needle)));
const hasRelative = (s: string) => /(^|[\s"'`])relative($|[\s"'`])/.test(s);

describe('AC-VIE-01.16: không có khoảng trống thừa do chữ ẩn lọt khỏi khung cuộn', () => {
  it('mọi khung overflow-y-auto của Bảng điều khiển kèm relative', () => {
    const found = readdirSync(path.join(client, 'dashboard'))
      .filter((f) => f.endsWith('.tsx'))
      .flatMap((f) => classStrings(read(`dashboard/${f}`), 'overflow-y-auto').map((s) => ({ f, s })));
    expect(found.length).toBeGreaterThanOrEqual(3);
    for (const { f, s } of found) expect(hasRelative(s), `${f}: ${s}`).toBe(true);
  });

  it('khung cuộn dùng chung có chữ ẩn hoặc phần tử absolute bên trong cũng kèm relative', () => {
    for (const [file, needle] of [
      ['ui/Drawer.tsx', 'overflow-y-auto'],
      ['delivery-plans/SnapshotDialog.tsx', 'overflow-y-auto'],
      ['notifications/NotificationBell.tsx', 'flex-1 divide-y'],
      ['position/ProjectionSection.tsx', 'max-h-96'],
      ['position/PositionDetailBody.tsx', 'max-sm:overflow-x-auto'],
    ]) {
      const found = classStrings(read(file), needle);
      expect(found.length, file).toBeGreaterThan(0);
      for (const s of found) expect(hasRelative(s), `${file}: ${s}`).toBe(true);
    }
    expect(read('ui/Dialog.tsx')).toContain('className={`relative flex max-h-full w-full ');
    // Thanh bên: khung cuộn giữ nguyên chuỗi class (AC-ALL-07.25); <nav> bên trong làm khối chứa cho chữ ẩn của đầu nhóm.
    expect(read('layout/Sidebar.tsx')).toContain('className={`relative flex flex-col gap-1 py-2 ');
  });
});
