// Chốt chặn hoàn tất của nhóm task i18n (AC-ALL-04.6): quét .ts/.tsx trong client/src NGOÀI client/src/i18n/ (nơi duy nhất được chứa chữ Việt),
// đếm DÒNG MÃ (đã bỏ chú thích) có chữ cái tiếng Việt có dấu, theo thư mục cấp một. Mỗi thư mục có một "danh sách miễn trừ" = số dòng đang còn
// chữ Việt viết cứng; số đếm chỉ được GIẢM (không vượt hạn mức), thư mục không có trong danh sách phải bằng 0. T3 chốt cả hai khối về 0, chỉ còn
// chú thích và tên riêng ghi rõ lý do. Khi dịch xong một thư mục: hạ hạn mức hoặc xóa dòng của nó (về 0).
// Hạn mức đo ngày 01/11/2026 lúc hoàn tất T1 (feat/b19-i18n-ha-tang). Hai khối T2 và T3 tách nhau để hai PR song song không sửa chung hàng.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// ───── Khối T2 (nhóm vị thế, nhánh feat/b20-i18n-vi-the): chỉ T2 sửa các dòng trong khối này ─────
const EXEMPT_T2: Record<string, number> = {
  dashboard: 0,
  position: 0,
  'delivery-plans': 0,
  'purchase-requests': 0,
};

// ───── Khối T3 (nhóm quản trị, nhánh feat/b21-i18n-quan-tri): chỉ T3 sửa các dòng trong khối này ─────
const EXEMPT_T3: Record<string, number> = {
  // Lý do duy nhất: catalog/CatalogPage.tsx giữ giá trị dữ liệu cố định 'Ngoài premix' (CHECK CK_dim_Material_Group) làm bộ lọc gửi server, không dịch (AC-ALL-04.4).
  catalog: 1,
};

// Thư mục của T1 (auth, layout, ui, api và file ở gốc client/src như App.tsx, main.tsx) KHÔNG có trong danh sách: bắt buộc bằng 0.
const EXEMPT: Record<string, number> = { ...EXEMPT_T2, ...EXEMPT_T3 };
const ROOT_GROUP = '(gốc)';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const I18N_DIR = path.join(clientSrc, 'i18n');
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

/** Bỏ chú thích /* … *\/ và // … (giữ "://" trong URL). */
function code(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** Số dòng mã (đã bỏ chú thích) có chữ cái tiếng Việt có dấu. */
function vietnameseLines(text: string): number {
  return code(text)
    .split('\n')
    .filter((line) => VIETNAMESE.test(line)).length;
}

/** Thư mục cấp một dưới client/src, hoặc ROOT_GROUP cho file nằm ngay ở gốc. */
function groupOf(file: string): string {
  const parts = path.relative(clientSrc, file).split(path.sep);
  return parts.length === 1 ? ROOT_GROUP : parts[0];
}

function countByGroup(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const file of sourceFiles(clientSrc)) {
    if (file.startsWith(I18N_DIR + path.sep)) continue;
    const group = groupOf(file);
    counts[group] = (counts[group] ?? 0) + vietnameseLines(readFileSync(file, 'utf8'));
  }
  return counts;
}

describe('không còn chữ Việt viết cứng ngoài client/src/i18n/ (danh sách miễn trừ chỉ giảm)', () => {
  it('AC-ALL-04.6: tự kiểm bộ lọc — bắt chữ Việt trong chuỗi và JSX, bỏ chú thích, không bắt tiếng Anh', () => {
    expect(vietnameseLines("const a = 'Đăng nhập';")).toBe(1);
    expect(vietnameseLines('<th>Tồn kho</th>\n<th>Stock</th>\n<td>Nguyên liệu</td>')).toBe(2);
    expect(vietnameseLines('// chú thích tiếng Việt\nconst x = 1;')).toBe(0);
    expect(vietnameseLines('/* khối chú thích\n nhiều dòng: Đã duyệt */\nconst y = 2;')).toBe(0);
    expect(vietnameseLines('const url = "http://x"; // Đã duyệt')).toBe(0);
    expect(vietnameseLines('const s = "Hello — world";')).toBe(0);
    expect(vietnameseLines("throw new Error('Chưa đăng nhập');")).toBe(1);
  });

  it('AC-ALL-04.6: tự kiểm — nhóm theo thư mục cấp một, file ở gốc vào nhóm riêng', () => {
    expect(groupOf(path.join(clientSrc, 'App.tsx'))).toBe(ROOT_GROUP);
    expect(groupOf(path.join(clientSrc, 'auth', 'LoginPage.tsx'))).toBe('auth');
    expect(groupOf(path.join(clientSrc, 'position', 'sub', 'x.tsx'))).toBe('position');
  });

  it('AC-ALL-04.6: hai khối miễn trừ không trùng thư mục, không có thư mục của T1', () => {
    const t1 = [ROOT_GROUP, 'auth', 'layout', 'ui', 'api', 'i18n'];
    expect(Object.keys(EXEMPT_T2).filter((k) => k in EXEMPT_T3)).toEqual([]);
    expect(Object.keys(EXEMPT).filter((k) => t1.includes(k))).toEqual([]);
  });

  const counts = countByGroup();

  it('có file để quét', () => {
    expect(Object.keys(counts).length).toBeGreaterThan(0);
  });

  it.each([ROOT_GROUP, 'auth', 'layout', 'ui', 'api'])('AC-ALL-04.6: thư mục của T1 "%s" phải bằng 0', (group) => {
    expect(counts[group] ?? 0).toBe(0);
  });

  it.each(Object.keys(EXEMPT_T2))('AC-ALL-04.2, AC-ALL-04.6: thư mục của nhóm vị thế (T2) "%s" đã dịch xong, bằng 0', (group) => {
    expect(EXEMPT_T2[group]).toBe(0);
    expect(counts[group] ?? 0).toBe(0);
  });

  it.each(Object.entries(EXEMPT))('AC-ALL-04.6: "%s" không vượt hạn mức miễn trừ %i dòng', (group, limit) => {
    expect(counts[group] ?? 0, `${group}: còn ${counts[group] ?? 0} dòng, hạn mức ${limit}. Dịch xong thì HẠ hạn mức trong test này`).toBeLessThanOrEqual(limit);
  });

  it('AC-ALL-04.6: mọi thư mục khác (kể cả thư mục mới) bằng 0', () => {
    const unexpected = Object.entries(counts).filter(([group, n]) => n > 0 && !(group in EXEMPT));
    expect(unexpected).toEqual([]);
  });
});
