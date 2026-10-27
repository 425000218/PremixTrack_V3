// Ma trận quyền bước 5a (đặc tả 3.3b; Q2 → Q4, Q7): so bốn nơi ghi cùng một ma trận — docs/domain/roles-permissions.md,
// seed 02_sys_Role.sql, migration 003, đáp án seedRoles.ts — và bộ quyền cố định ADMIN trong code (A4).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ADMIN_PERMISSIONS, PERMISSIONS, resolvePermissions } from '../../src/modules/auth/domain/permissions.js';
import { SEED_MATRIX, SEED_ROLE_CODES, seedPermissions, type SeedRole } from '../fixtures/seedRoles.js';

const root = path.resolve(__dirname, '../../..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

/** Bảng mục 2 của roles-permissions.md: mã → vai trò có dấu ✓ (4 cột cuối là ADMIN, PLANNER, FACTORY, VIEWER). */
function docMatrix(): Map<string, SeedRole[]> {
  const md = read('docs/domain/roles-permissions.md');
  const section = md.slice(md.indexOf('## 2.'), md.indexOf('## 3.'));
  const out = new Map<string, SeedRole[]>();
  for (const line of section.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    const m = /^`([a-z.-]+)`$/.exec(cells[2] ?? '');
    if (!m || cells.length < 9) continue;
    const marks = cells.slice(4, 8);
    out.set(m[1], SEED_ROLE_CODES.filter((_, i) => marks[i].startsWith('✓')));
  }
  return out;
}

function sqlPairs(file: string): Array<readonly [string, string]> {
  return [...read(file).matchAll(/\(N'([A-Z_]+)',\s*N'([a-z.-]+)'\)/g)].map((m) => [m[1], m[2]] as const);
}

describe('AC-ADM-04.4: ADMIN là vai trò hệ thống với bộ 21 quyền cố định (A4, Q-028, tính trong code)', () => {
  it('ADMIN_PERMISSIONS có 21 mã đúng danh mục, không trùng, và khớp cột ADMIN của đáp án', () => {
    expect(ADMIN_PERMISSIONS).toHaveLength(21);
    expect(new Set(ADMIN_PERMISSIONS).size).toBe(21);
    expect(ADMIN_PERMISSIONS.every((p) => PERMISSIONS.includes(p))).toBe(true);
    expect(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p))).toEqual(seedPermissions('ADMIN'));
  });

  it('ADMIN không còn 9 mã nghiệp vụ điều phối, dù dòng CSDL còn sót', () => {
    const cu = [
      'import.run', 'demand-override.edit', 'block.create', 'block.release', 'delivery-plan.edit',
      'purchase-request.create', 'purchase-request.status', 'purchase-request.export', 'factory-material.edit',
    ];
    const r = resolvePermissions('ADMIN', [...PERMISSIONS]);
    for (const code of cu) expect(r).not.toContain(code);
    expect(r).toContain('audit.view');
    expect(r).toHaveLength(21);
  });

  it('vai trò khác ADMIN vẫn lấy quyền từ dòng CSDL, bỏ mã lạ', () => {
    expect(resolvePermissions('PLANNER', ['import.run', 'ma.la', 'audit.view'])).toEqual(['import.run', 'audit.view']);
  });
});

describe('AC-ADM-03.4: audit.view chỉ ADMIN; ma trận Q2 → Q4 trong code', () => {
  it('danh mục có 31 mã; số mã mỗi vai trò: ADMIN 21, PLANNER 20, FACTORY 10, VIEWER 6 (57 dòng)', () => {
    expect(PERMISSIONS).toHaveLength(31);
    const n = Object.fromEntries(SEED_ROLE_CODES.map((r) => [r, seedPermissions(r).length]));
    expect(n).toEqual({ ADMIN: 21, PLANNER: 20, FACTORY: 10, VIEWER: 6 });
  });

  it('audit.view chỉ ADMIN (Q7)', () => {
    expect(SEED_MATRIX['audit.view']).toEqual(['ADMIN']);
  });

  it('Q-028: purchase-need.view cho ADMIN và PLANNER, purchase-need.edit chỉ PLANNER', () => {
    expect(SEED_MATRIX['purchase-need.view']).toEqual(['ADMIN', 'PLANNER']);
    expect(SEED_MATRIX['purchase-need.edit']).toEqual(['PLANNER']);
  });

  it('Q3: FACTORY có delivery-plan.edit, demand-override.edit; Q4: factory-material.edit chỉ PLANNER; Q2: ADMIN không nghiệp vụ', () => {
    expect(SEED_MATRIX['delivery-plan.edit']).toEqual(['PLANNER', 'FACTORY']);
    expect(SEED_MATRIX['demand-override.edit']).toEqual(['PLANNER', 'FACTORY']);
    expect(SEED_MATRIX['factory-material.edit']).toEqual(['PLANNER']);
    expect(SEED_MATRIX['import.run']).toEqual(['PLANNER']);
  });
});

describe('seed, migration, tài liệu khớp đáp án ma trận', () => {
  it('docs/domain/roles-permissions.md: từng mã có đúng vai trò như đáp án, đủ 31 mã', () => {
    const doc = docMatrix();
    expect([...doc.keys()].sort()).toEqual([...PERMISSIONS].sort());
    for (const p of PERMISSIONS) expect({ p, roles: doc.get(p) }).toEqual({ p, roles: SEED_MATRIX[p] });
  });

  it('database/seed/02_sys_Role.sql: đúng 57 dòng, đúng từng cặp (vai trò, mã)', () => {
    const pairs = sqlPairs('database/seed/02_sys_Role.sql');
    expect(pairs).toHaveLength(57);
    expect(new Set(pairs.map(([r, p]) => `${r}|${p}`)).size).toBe(57);
    for (const role of SEED_ROLE_CODES) {
      const fromSql = pairs.filter(([r]) => r === role).map(([, p]) => p);
      expect(PERMISSIONS.filter((p) => fromSql.includes(p))).toEqual(seedPermissions(role));
      expect(fromSql).toHaveLength(seedPermissions(role).length);
    }
  });

  it('migration 003: xóa đúng 9 dòng của ADMIN, thêm đúng 4 dòng mới, chạy lại được', () => {
    const sql = read('database/migrations/003_permission_matrix_5a.sql');
    const del = sql.slice(sql.indexOf('DELETE'), sql.indexOf('-- 2)'));
    const deleted = [...del.matchAll(/N'([a-z.-]+)'/g)].map((m) => m[1]).filter((c) => c !== 'ADMIN');
    expect(deleted.sort()).toEqual(
      ['block.create', 'block.release', 'delivery-plan.edit', 'demand-override.edit', 'factory-material.edit', 'import.run',
        'purchase-request.create', 'purchase-request.export', 'purchase-request.status'],
    );
    expect(sqlPairs('database/migrations/003_permission_matrix_5a.sql').map(([r, p]) => `${r}|${p}`).sort()).toEqual(
      ['ADMIN|audit.view', 'FACTORY|delivery-plan.edit', 'FACTORY|demand-override.edit', 'PLANNER|factory-material.edit'],
    );
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('BEGIN CATCH');
    expect(sql).toContain('THROW');
    // Kết quả migration 003 trên DB cũ (59 dòng) = 54 dòng bước 5a; seed hiện tại còn thêm 3 dòng của migration 005 (F08b): ADMIN +1, PLANNER +2.
    expect(28 - 9 + 1 + 1).toBe(seedPermissions('ADMIN').length);
    expect(17 + 1 + 2).toBe(seedPermissions('PLANNER').length);
    expect(8 + 2).toBe(seedPermissions('FACTORY').length);
  });

  it('migration 005 (Q-028): thêm đúng 3 dòng purchase-need.*, chạy lại được; 54 + 3 = 57', () => {
    const file = 'database/migrations/005_permission_purchase_need.sql';
    const sql = read(file);
    expect(sqlPairs(file).map(([r, p]) => `${r}|${p}`).sort()).toEqual(
      ['ADMIN|purchase-need.view', 'PLANNER|purchase-need.edit', 'PLANNER|purchase-need.view'],
    );
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('BEGIN CATCH');
    expect(sql).toContain('THROW');
    expect(sql).not.toMatch(/DELETE/);
    expect(20 + 1).toBe(seedPermissions('ADMIN').length);
    expect(18 + 2).toBe(seedPermissions('PLANNER').length);
  });
});
