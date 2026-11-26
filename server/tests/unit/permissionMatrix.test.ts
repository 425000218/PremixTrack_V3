// Ma trận quyền (đặc tả 3.3b; Q3, Q4, Q7; ADMIN đủ mọi quyền từ 08/11/2026 BR-58, thay Q2): so bốn nơi ghi cùng một ma trận —
// docs/domain/roles-permissions.md, seed 02_sys_Role.sql, migration, đáp án seedRoles.ts — và quyền cố định ADMIN trong code (A4).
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

describe('AC-ADM-04.6, AC-ADM-04.7: ADMIN luôn có MỌI quyền của danh mục (BR-58, A4, tính trong code)', () => {
  it('AC-ADM-04.6: ADMIN_PERMISSIONS = toàn bộ danh mục (36 mã, không trùng) và khớp cột ADMIN của đáp án', () => {
    expect(ADMIN_PERMISSIONS).toHaveLength(36);
    expect([...ADMIN_PERMISSIONS]).toEqual([...PERMISSIONS]);
    expect(new Set(ADMIN_PERMISSIONS).size).toBe(PERMISSIONS.length);
    expect(PERMISSIONS.filter((p) => ADMIN_PERMISSIONS.includes(p))).toEqual(seedPermissions('ADMIN'));
  });

  it('AC-ADM-04.7: ADMIN đủ mọi mã (kể cả import.run) dù dòng CSDL trống, thiếu hay thừa mã lạ; mã lạ bị bỏ (G5)', () => {
    expect(resolvePermissions('ADMIN', [])).toEqual([...PERMISSIONS]);
    expect(resolvePermissions('ADMIN', ['dashboard.view'])).toEqual([...PERMISSIONS]);
    const r = resolvePermissions('ADMIN', [...PERMISSIONS, 'ma.la']);
    expect(r).toEqual([...PERMISSIONS]);
    expect(r).toContain('import.run');
    expect(r).toContain('audit.view');
  });

  it('chỉ đúng mã ADMIN được toàn quyền: vai trò khác (kể cả tên gần giống) vẫn theo dòng CSDL', () => {
    expect(resolvePermissions('FULL', ['dashboard.view'])).toEqual(['dashboard.view']);
    expect(resolvePermissions('admin', ['dashboard.view'])).toEqual(['dashboard.view']);
  });

  it('vai trò khác ADMIN vẫn lấy quyền từ dòng CSDL, bỏ mã lạ', () => {
    expect(resolvePermissions('PLANNER', ['import.run', 'ma.la', 'audit.view'])).toEqual(['import.run', 'audit.view']);
  });
});

describe('AC-ADM-03.4: audit.view chỉ ADMIN; ma trận Q3, Q4 trong code', () => {
  it('AC-RPT-00.4: danh mục có 36 mã; số mã mỗi vai trò: ADMIN 36, PLANNER 25, FACTORY 12, VIEWER 8 (81 dòng)', () => {
    expect(PERMISSIONS).toHaveLength(36);
    const n = Object.fromEntries(SEED_ROLE_CODES.map((r) => [r, seedPermissions(r).length]));
    expect(n).toEqual({ ADMIN: 36, PLANNER: 25, FACTORY: 12, VIEWER: 8 });
  });

  it('audit.view chỉ ADMIN (Q7)', () => {
    expect(SEED_MATRIX['audit.view']).toEqual(['ADMIN']);
  });

  it('Q-028 + BR-58: purchase-need.view và purchase-need.edit cho ADMIN và PLANNER (ADMIN đủ mọi quyền)', () => {
    expect(SEED_MATRIX['purchase-need.view']).toEqual(['ADMIN', 'PLANNER']);
    expect(SEED_MATRIX['purchase-need.edit']).toEqual(['ADMIN', 'PLANNER']);
  });

  it('Q3: FACTORY có delivery-plan.edit, demand-override.edit; Q4: factory-material.edit không cho FACTORY, VIEWER; BR-58: ADMIN có hết', () => {
    expect(SEED_MATRIX['delivery-plan.edit']).toEqual(['ADMIN', 'PLANNER', 'FACTORY']);
    expect(SEED_MATRIX['demand-override.edit']).toEqual(['ADMIN', 'PLANNER', 'FACTORY']);
    expect(SEED_MATRIX['factory-material.edit']).toEqual(['ADMIN', 'PLANNER']);
    expect(SEED_MATRIX['import.run']).toEqual(['ADMIN', 'PLANNER']);
  });
});

describe('seed, migration, tài liệu khớp đáp án ma trận', () => {
  it('AC-RPT-00.4 docs/domain/roles-permissions.md: từng mã có đúng vai trò như đáp án, đủ 36 mã', () => {
    const doc = docMatrix();
    expect([...doc.keys()].sort()).toEqual([...PERMISSIONS].sort());
    for (const p of PERMISSIONS) expect({ p, roles: doc.get(p) }).toEqual({ p, roles: SEED_MATRIX[p] });
  });

  it('AC-RPT-00.4 database/seed/02_sys_Role.sql: đúng 81 dòng, đúng từng cặp (vai trò, mã)', () => {
    const pairs = sqlPairs('database/seed/02_sys_Role.sql');
    expect(pairs).toHaveLength(81);
    expect(new Set(pairs.map(([r, p]) => `${r}|${p}`)).size).toBe(81);
    for (const role of SEED_ROLE_CODES) {
      const fromSql = pairs.filter(([r]) => r === role).map(([, p]) => p);
      expect(PERMISSIONS.filter((p) => fromSql.includes(p))).toEqual(seedPermissions(role));
      expect(fromSql).toHaveLength(seedPermissions(role).length);
    }
  });

  it('migration 003 (lịch sử; migration 008 đảo ngược phần ADMIN): xóa đúng 9 dòng của ADMIN, thêm đúng 4 dòng mới, chạy lại được', () => {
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
    // Kết quả migration 003 trên DB cũ (59 dòng) = 54 dòng bước 5a; seed còn thêm 3 dòng của migration 005 (F08b): ADMIN +1, PLANNER +2;
    // migration 008 (BR-58) thêm lại 10 dòng cho ADMIN → 31; migration 009 (F09) thêm 4 mã transfer-request.* (ADMIN, PLANNER +4, FACTORY, VIEWER +1).
    // migration 011 (F10) thêm report.view cho cả bốn vai trò (+1 mỗi vai trò).
    expect(28 - 9 + 1 + 1 + 10 + 4 + 1).toBe(seedPermissions('ADMIN').length);
    expect(17 + 1 + 2 + 4 + 1).toBe(seedPermissions('PLANNER').length);
    expect(8 + 2 + 1 + 1).toBe(seedPermissions('FACTORY').length);
  });

  it('migration 005 (Q-028): thêm đúng 3 dòng purchase-need.*, chạy lại được; 54 + 3 = 57 (rồi 008: 67, 009: 77)', () => {
    const file = 'database/migrations/005_permission_purchase_need.sql';
    const sql = read(file);
    expect(sqlPairs(file).map(([r, p]) => `${r}|${p}`).sort()).toEqual(
      ['ADMIN|purchase-need.view', 'PLANNER|purchase-need.edit', 'PLANNER|purchase-need.view'],
    );
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('BEGIN CATCH');
    expect(sql).toContain('THROW');
    expect(sql).not.toMatch(/\bDELETE\b/);
    expect(20 + 1 + 10 + 4 + 1).toBe(seedPermissions('ADMIN').length);
    expect(18 + 2 + 4 + 1).toBe(seedPermissions('PLANNER').length);
  });

  it('AC-ADM-04.6 migration 008 (BR-58): thêm đúng 10 dòng còn thiếu của ADMIN, không xóa, chạy lại được; 21 + 10 = 31', () => {
    const file = 'database/migrations/008_admin_full_permissions.sql';
    const sql = read(file);
    const added = sqlPairs(file).map(([r, p]) => `${r}|${p}`).sort();
    expect(added).toHaveLength(10);
    expect(added.every((x) => x.startsWith('ADMIN|'))).toBe(true);
    // 21 mã ADMIN cũ + 10 mã thêm = toàn bộ danh mục tại thời điểm migration 008 (trước 4 mã transfer-request.* của migration 009), không trùng.
    const cu = ['dashboard.view', 'position.view', 'import.view', 'catalog.view', 'material.edit', 'supplier.edit', 'threshold.edit', 'system-config.edit', 'block.view', 'delivery-plan.view', 'purchase-request.view', 'purchase-need.view', 'transfer.view', 'user.view', 'user.create', 'user.update', 'user.delete', 'role.view', 'role.manage', 'api-docs.view', 'audit.view'];
    const them = added.map((x) => x.split('|')[1]);
    expect(them.some((c) => cu.includes(c))).toBe(false);
    expect([...cu, ...them].sort()).toEqual(PERMISSIONS.filter((p) => !p.startsWith('transfer-request.') && p !== 'report.view').sort());
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('BEGIN CATCH');
    expect(sql).toContain('THROW');
    expect(sql).not.toMatch(/DELETE\s+(FROM\s+)?dbo/i);
  });

  it('AC-SUP-13.10 migration 009 (F09, BR-66): thêm đúng 10 dòng transfer-request.*, không xóa, chạy lại được; 67 + 10 = 77', () => {
    const file = 'database/migrations/009_transfer_request.sql';
    const sql = read(file);
    const added = sqlPairs(file).map(([r, p]) => `${r}|${p}`).sort();
    const codes = ['transfer-request.view', 'transfer-request.create', 'transfer-request.status', 'transfer-request.export'] as const;
    // ADMIN, PLANNER đủ 4; FACTORY, VIEWER chỉ view (BR-66).
    expect(added).toEqual(
      [...codes.map((c) => `ADMIN|${c}`), ...codes.map((c) => `PLANNER|${c}`), 'FACTORY|transfer-request.view', 'VIEWER|transfer-request.view'].sort(),
    );
    for (const c of codes) expect(PERMISSIONS).toContain(c);
    expect(SEED_MATRIX['transfer-request.view']).toEqual(['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER']);
    for (const c of codes.slice(1)) expect(SEED_MATRIX[c]).toEqual(['ADMIN', 'PLANNER']);
    // Seed cho DB mới có đúng 10 dòng ấy.
    const seed = sqlPairs('database/seed/02_sys_Role.sql').map(([r, p]) => `${r}|${p}`);
    for (const x of added) expect(seed).toContain(x);
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('BEGIN CATCH');
    expect(sql).toContain('THROW');
    expect(sql).not.toMatch(/DELETE\s+(FROM\s+)?dbo/i);
    expect(67 + added.length).toBe(77);
  });

  it('AC-RPT-00.4 migration 011 (F10, BR-75): thêm đúng 4 dòng report.view (ADMIN, PLANNER, FACTORY, VIEWER), không xóa, chạy lại được; 77 + 4 = 81', () => {
    const file = 'database/migrations/011_report_permission.sql';
    const sql = read(file);
    const added = sqlPairs(file).map(([r, p]) => `${r}|${p}`).sort();
    expect(added).toEqual(['ADMIN|report.view', 'FACTORY|report.view', 'PLANNER|report.view', 'VIEWER|report.view']);
    expect(PERMISSIONS).toContain('report.view');
    expect(SEED_MATRIX['report.view']).toEqual(['ADMIN', 'PLANNER', 'FACTORY', 'VIEWER']);
    const seed = sqlPairs('database/seed/02_sys_Role.sql').map(([r, p]) => `${r}|${p}`);
    for (const x of added) expect(seed).toContain(x);
    expect(sql).toContain('NOT EXISTS');
    expect(sql).toContain('BEGIN TRANSACTION');
    expect(sql).toContain('BEGIN CATCH');
    expect(sql).toContain('THROW');
    expect(sql).not.toMatch(/^\s*DELETE\s/im); // DELETE chỉ nằm trong chú thích hoàn tác
    expect(sql).not.toMatch(/CREATE\s+TABLE|ALTER\s+TABLE|CREATE\s+(UNIQUE\s+)?(NONCLUSTERED\s+)?INDEX/i); // không đổi schema (G2)
    // Vai trò tự tạo không được gán tự động.
    expect(sqlPairs(file).every(([r]) => (SEED_ROLE_CODES as string[]).includes(r))).toBe(true);
    expect(77 + added.length).toBe(81);
  });
});
