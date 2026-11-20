// Từ điển VI/EN (AC-ALL-04.6): mỗi client/src/i18n/messages/<module>.ts xuất `vi` và `en` CÙNG bộ khóa, không giá trị rỗng, hàm có tham số
// cùng số tham số, `en` không lẫn chữ có dấu tiếng Việt. TypeScript (`en: typeof vi`, chạy ở `tsc -b`) đã báo lỗi khi `en` thiếu khóa;
// test này là chốt thứ hai chạy trong `npm test` và còn bắt giá trị rỗng, tiếng Việt lọt vào `en`, file chưa được gộp ở dictionary.ts.
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const i18nDir = path.resolve(__dirname, '../../../client/src/i18n');
const messagesDir = path.join(i18nDir, 'messages');
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

type Leaf = string | ((...args: unknown[]) => string);
type Tree = { [key: string]: Leaf | Tree };

/** "a.b.c" → giá trị lá (chuỗi hoặc hàm). */
function flatten(tree: Tree, prefix = ''): Map<string, Leaf> {
  const out = new Map<string, Leaf>();
  for (const [key, value] of Object.entries(tree)) {
    const full = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string' || typeof value === 'function') out.set(full, value);
    else for (const [k, v] of flatten(value, full)) out.set(k, v);
  }
  return out;
}

/** Chữ hiển thị của một lá: chuỗi giữ nguyên; hàm gọi với số 7 (không được ném lỗi). */
function render(leaf: Leaf): string {
  if (typeof leaf === 'string') return leaf;
  try {
    return leaf(...Array.from({ length: leaf.length }, () => 7));
  } catch {
    return leaf(...Array.from({ length: leaf.length }, () => 'x'));
  }
}

const files = readdirSync(messagesDir).filter((f) => f.endsWith('.ts')).sort();
const dictionaryText = readFileSync(path.join(i18nDir, 'dictionary.ts'), 'utf8');

interface Loaded {
  vi: Tree;
  en: Tree;
}
const modules = new Map<string, Loaded>();
for (const file of files) {
  modules.set(file, (await import(/* @vite-ignore */ pathToFileURL(path.join(messagesDir, file)).href)) as Loaded);
}

describe('từ điển VI/EN theo module', () => {
  it('AC-ALL-04.6: có đủ 24 file module (common và 23 module màn hình; reports từ F10, AC-RPT-00.8; mỗi báo cáo một file reports<Tên>.ts, B2 thêm reportsInbound, B3 thêm reportsSupplier, B4 thêm reportsPo, B6 thêm reportsForecast), file nào cũng xuất vi và en', () => {
    expect(files).toEqual(
      [
        'audit', 'auth', 'blocks', 'catalog', 'common', 'dashboard', 'dataFreshness', 'deliveryPlans', 'health', 'home',
        'imports', 'layout', 'position', 'purchaseRequests', 'reports', 'reportsConsumption', 'reportsForecast', 'reportsInbound', 'reportsPo', 'reportsSupplier', 'roles', 'transferRequests', 'transfers', 'users',
      ].map((m) => `${m}.ts`),
    );
    for (const [file, mod] of modules) {
      expect(typeof mod.vi, `${file}: thiếu vi`).toBe('object');
      expect(typeof mod.en, `${file}: thiếu en`).toBe('object');
    }
  });

  it.each(files)('AC-ALL-04.6: %s được gộp ở dictionary.ts (cả vi lẫn en)', (file) => {
    const name = file.replace(/\.ts$/, '');
    expect(dictionaryText).toContain(`from './messages/${name}'`);
    expect(dictionaryText).toContain(`${name}: ${name}.vi`);
    expect(dictionaryText).toContain(`${name}: ${name}.en`);
  });

  describe.each(files)('%s', (file) => {
    const { vi, en } = modules.get(file)!;
    const viLeaves = flatten(vi);
    const enLeaves = flatten(en);

    it('AC-ALL-04.6: en có đúng bộ khóa của vi (không thiếu, không thừa)', () => {
      expect([...enLeaves.keys()].sort()).toEqual([...viLeaves.keys()].sort());
    });

    it('AC-ALL-04.6: không giá trị rỗng ở cả hai ngôn ngữ, hàm cùng số tham số', () => {
      for (const [key, leaf] of viLeaves) {
        const other = enLeaves.get(key);
        if (!other) continue; // thiếu khóa đã báo ở ca trên
        expect(typeof other, `${key}: kiểu khác nhau`).toBe(typeof leaf);
        if (typeof leaf === 'function' && typeof other === 'function') expect(other.length, `${key}: số tham số`).toBe(leaf.length);
        // Giá trị cố ý rỗng không có: dấu gạch "—" là chữ hợp lệ.
        expect(render(leaf).trim(), `vi.${key} rỗng`).not.toBe('');
        expect(render(other).trim(), `en.${key} rỗng`).not.toBe('');
      }
    });

    it('AC-ALL-04.6: en không có dấu tiếng Việt', () => {
      for (const [key, leaf] of enLeaves) expect(render(leaf), `en.${key}`).not.toMatch(VIETNAMESE);
    });
  });

  it('AC-ALL-04.6: tự kiểm — bộ lọc dấu tiếng Việt bắt được chữ Việt và bỏ qua tiếng Anh, dấu gạch dài', () => {
    expect('Đăng nhập').toMatch(VIETNAMESE);
    expect('Tìm kiếm').toMatch(VIETNAMESE);
    expect('Sign in — PremixTrack').not.toMatch(VIETNAMESE);
  });

  it('AC-ALL-04.6: tự kiểm — flatten, so khóa phát hiện khóa thiếu', () => {
    const a = flatten({ x: 'a', y: { z: 'b', f: (n: unknown) => `${n}` } });
    expect([...a.keys()].sort()).toEqual(['x', 'y.f', 'y.z']);
    expect(render(a.get('y.f')!)).toBe('7');
  });
});
