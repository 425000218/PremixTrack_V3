// G2, G1, G10 trên DB thật: PremixTrack_V3 sau khi chạy schema + seed (database/scripts/run-sql.ps1).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { ConnectionPool } from 'mssql';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PERMISSIONS } from '../../src/modules/auth/domain/permissions.js';
import { connect, dbConfigured } from './dbSandbox.js';

const baseline = JSON.parse(readFileSync(path.resolve(__dirname, '../../../database/baseline.json'), 'utf8')) as {
  v3: {
    tables: number;
    check: number;
    foreignKey: number;
    unique: number;
    names: { check: string[]; foreignKey: string[]; unique: string[] };
    tableColumns: Record<string, string[]>;
  };
};

describe.skipIf(!dbConfigured)('PremixTrack_V3 trên SQL Server', () => {
  let pool: ConnectionPool;
  const q = async <T>(text: string) => (await pool.request().query<T>(text)).recordset;

  beforeAll(async () => {
    pool = await connect();
  });
  afterAll(async () => {
    await pool?.close();
  });

  it('đúng DB, mức tương thích 150 (G10), RCSI, collation tiếng Việt UTF-8', async () => {
    const [db] = await q<{ name: string; compat: number; rcsi: boolean; collation: string }>(
      `SELECT name, compatibility_level AS compat, is_read_committed_snapshot_on AS rcsi, collation_name AS collation
       FROM sys.databases WHERE database_id = DB_ID()`,
    );
    expect(db).toEqual({ name: 'PremixTrack_V3', compat: 150, rcsi: true, collation: 'Vietnamese_100_CI_AS_SC_UTF8' });
  });

  it('số và tên CHECK, FK, UNIQUE đúng baseline (G2)', async () => {
    const names = async (text: string) => (await q<{ n: string }>(text)).map((r) => r.n).sort();
    expect(await names('SELECT name AS n FROM sys.check_constraints')).toEqual([...baseline.v3.names.check].sort());
    expect(await names('SELECT name AS n FROM sys.foreign_keys')).toEqual([...baseline.v3.names.foreignKey].sort());
    expect(
      await names(`SELECT i.name AS n FROM sys.indexes i JOIN sys.tables t ON t.object_id = i.object_id
                   WHERE i.is_unique_constraint = 1 OR (i.is_unique = 1 AND i.is_primary_key = 0)`),
    ).toEqual([...baseline.v3.names.unique].sort());
  });

  it('bảng, cột đúng baseline, đúng thứ tự cột (G2, K3)', async () => {
    const rows = await q<{ t: string; c: string }>(
      `SELECT t.name AS t, c.name AS c FROM sys.tables t JOIN sys.columns c ON c.object_id = t.object_id
       WHERE t.is_ms_shipped = 0 ORDER BY t.name, c.column_id`,
    );
    const tables: Record<string, string[]> = {};
    for (const r of rows) (tables[r.t] ??= []).push(r.c);
    expect(tables).toEqual(baseline.v3.tableColumns);
  });

  it('chuỗi tiếng Việt trong ràng buộc và module không hỏng (G1)', async () => {
    const [ck] = await q<{ d: string }>(`SELECT definition AS d FROM sys.check_constraints WHERE name = 'CK_dim_Material_Group'`);
    expect(ck.d).toContain('Ngoài premix');
    // So nhị phân: DB dùng Vietnamese_100_CI_AS, nếu không thì 'Ã' khớp cả chữ 'ã' đúng (vd "đã") → báo nhầm.
    const bad = await q<{ n: string }>(
      `SELECT OBJECT_NAME(object_id) AS n FROM sys.sql_modules
       WHERE definition COLLATE Latin1_General_BIN LIKE N'%á»%' OR definition COLLATE Latin1_General_BIN LIKE N'%áº%'
          OR definition COLLATE Latin1_General_BIN LIKE N'%Ã%' OR definition COLLATE Latin1_General_BIN LIKE N'%Ä‘%'`,
    );
    expect(bad).toEqual([]);
  });

  // Chỉ kiểm 4 vai trò GỐC; bỏ qua vai trò tự tạo (vd FULL) vì chủ dự án có thể tạo thêm ở màn Phân quyền.
  it('seed: một dòng cfg_System, 4 vai trò gốc đủ quyền (ADMIN = toàn bộ danh mục, PLANNER 25, FACTORY 12, VIEWER 8; DB cũ cần migration 003, 005, 008, 009, 011)', async () => {
    const [cfg] = await q<{ n: number; stale: number }>('SELECT COUNT(*) AS n, MAX(StaleDataDays) AS stale FROM dbo.cfg_System');
    expect(cfg).toEqual({ n: 1, stale: 2 });
    const perms = await q<{ r: string; n: number }>(
      `SELECT RoleCode AS r, COUNT(*) AS n FROM dbo.sys_Role_Permission
       WHERE RoleCode IN (N'ADMIN', N'PLANNER', N'FACTORY', N'VIEWER') GROUP BY RoleCode ORDER BY RoleCode`,
    );
    expect(perms).toEqual([
      { r: 'ADMIN', n: PERMISSIONS.length },
      { r: 'FACTORY', n: 12 },
      { r: 'PLANNER', n: 25 },
      { r: 'VIEWER', n: 8 },
    ]);
    const roles = await q<{ r: string }>(`SELECT RoleCode AS r FROM dbo.sys_Role WHERE RoleCode IN (N'ADMIN', N'PLANNER', N'FACTORY', N'VIEWER')`);
    expect(roles.map((x) => x.r).sort()).toEqual(['ADMIN', 'FACTORY', 'PLANNER', 'VIEWER']);
    const [role] = await q<{ name: string }>(`SELECT RoleName AS name FROM dbo.sys_Role WHERE RoleCode = 'ADMIN'`);
    expect(role.name).toBe('Quản trị hệ thống');
  });
});
