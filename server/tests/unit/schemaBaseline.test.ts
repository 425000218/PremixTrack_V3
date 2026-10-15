// G2 (test tĩnh, không cần DB): file schema bản 3 khớp database/baseline.json — không mất CHECK, FK, UNIQUE,
// không đổi tên bảng, cột của FE (K3); phần thêm đúng Phụ lục A. Bản chạy trên DB thật: tests/db/schema.db.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { summarizeSchema } from '../support/sqlSchema.js';

const repoRoot = path.resolve(__dirname, '../../..');
const baseline = JSON.parse(readFileSync(path.join(repoRoot, 'database/baseline.json'), 'utf8')) as {
  fe: { tables: number; check: number; foreignKey: number; unique: number; tableColumns: Record<string, string[]> };
  v3: {
    tables: number;
    check: number;
    foreignKey: number;
    unique: number;
    names: { check: string[]; foreignKey: string[]; unique: string[] };
    tableColumns: Record<string, string[]>;
  };
};
const schema = summarizeSchema(readFileSync(path.join(repoRoot, 'database/schema/PremixTrack_V3_Schema.sql'), 'utf8'));

describe('schema PremixTrack_V3 so với baseline (G2)', () => {
  it('số bảng, CHECK, FK, UNIQUE đúng baseline', () => {
    expect({
      tables: Object.keys(schema.tables).length,
      check: schema.check.length,
      foreignKey: schema.foreignKey.length,
      unique: schema.unique.length,
    }).toEqual({ tables: baseline.v3.tables, check: baseline.v3.check, foreignKey: baseline.v3.foreignKey, unique: baseline.v3.unique });
  });

  it('đúng tên từng ràng buộc (không đổi tên, không thay ràng buộc này bằng ràng buộc khác)', () => {
    expect([...schema.check].sort()).toEqual([...baseline.v3.names.check].sort());
    expect([...schema.foreignKey].sort()).toEqual([...baseline.v3.names.foreignKey].sort());
    expect([...schema.unique].sort()).toEqual([...baseline.v3.names.unique].sort());
  });

  it('bản 3 chỉ THÊM so với FE: số ràng buộc không ít hơn FE', () => {
    expect(schema.check.length).toBeGreaterThanOrEqual(baseline.fe.check);
    expect(schema.foreignKey.length).toBeGreaterThanOrEqual(baseline.fe.foreignKey);
    expect(schema.unique.length).toBeGreaterThanOrEqual(baseline.fe.unique);
  });

  it.each(Object.entries(baseline.fe.tableColumns))('giữ nguyên bảng %s và mọi cột của FE (K3)', (table, columns) => {
    expect(schema.tables[table], `mất bảng ${table}`).toBeDefined();
    for (const c of columns) expect(schema.tables[table], `${table}.${c}`).toContain(c);
  });

  it('danh sách cột từng bảng đúng baseline bản 3', () => {
    expect(schema.tables).toEqual(baseline.v3.tableColumns);
  });

  it('có các phần Phụ lục A: sys_Audit_Log, 4 cột cfg_System, dim_Factory_Material.IsActive', () => {
    expect(schema.tables.sys_Audit_Log).toEqual(
      expect.arrayContaining(['UserID', 'Action', 'EntityType', 'EntityKey', 'Result', 'OccurredAt']),
    );
    expect(schema.tables.cfg_System).toEqual(
      expect.arrayContaining(['UnusedStockDays', 'ReorderCoverDays', 'UsageDeviationPct', 'StaleDataDays']),
    );
    expect(schema.tables.dim_Factory_Material).toContain('IsActive');
  });
});
