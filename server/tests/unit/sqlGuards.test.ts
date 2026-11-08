// Chốt chặn tĩnh trên mọi file .sql trong database/ (kế hoạch mục 5):
//   G1 không có chữ tiếng Việt hỏng; G7 không RAISERROR; G10 không hàm chỉ có ở SQL Server 2022;
//   G3 stored procedure không tự tính công thức; tên SP đúng usp_<Module>_<HànhĐộng>; DB đúng PremixTrack_V3.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const databaseDir = path.resolve(__dirname, '../../../database');

function sqlFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sqlFiles(full);
    return full.endsWith('.sql') ? [full] : [];
  });
}

/** Bỏ chú thích để không bắt nhầm chữ trong lời giải thích (ví dụ "không dùng GREATEST"). */
function code(sql: string): string {
  return sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
}

const files = sqlFiles(databaseDir);
const rel = (f: string) => path.relative(databaseDir, f).replaceAll('\\', '/');
const procedureFiles = files.filter((f) => rel(f).startsWith('procedures/'));

/** Hàm, cú pháp chỉ có từ SQL Server 2022 (mức 150 không chặn hết — G10). */
const SQL2022_ONLY: [string, RegExp][] = [
  ['GREATEST', /\bGREATEST\s*\(/i],
  ['LEAST', /\bLEAST\s*\(/i],
  ['DATETRUNC', /\bDATETRUNC\s*\(/i],
  ['DATE_BUCKET', /\bDATE_BUCKET\s*\(/i],
  ['GENERATE_SERIES', /\bGENERATE_SERIES\s*\(/i],
  ['IS [NOT] DISTINCT FROM', /\bIS\s+(?:NOT\s+)?DISTINCT\s+FROM\b/i],
  ['JSON_OBJECT', /\bJSON_OBJECT\s*\(/i],
  ['JSON_ARRAY', /\bJSON_ARRAY\s*\(/i],
  ['JSON_PATH_EXISTS', /\bJSON_PATH_EXISTS\s*\(/i],
  ['ISJSON(…, type)', /\bISJSON\s*\([^)]*,/i],
  ['APPROX_PERCENTILE', /\bAPPROX_PERCENTILE_(?:CONT|DISC)\s*\(/i],
  ['STRING_SPLIT(…, …, enable_ordinal)', /\bSTRING_SPLIT\s*\([^)]*,[^)]*,/i],
  ['LTRIM/RTRIM/TRIM có tham số ký tự', /\b(?:LTRIM|RTRIM)\s*\([^()]*,|\bTRIM\s*\(\s*(?:LEADING|TRAILING|BOTH)\b/i],
  ['WINDOW clause', /\bWINDOW\s+\w+\s+AS\s*\(/i],
  ['FIRST_VALUE/LAST_VALUE IGNORE NULLS', /\b(?:IGNORE|RESPECT)\s+NULLS\b/i],
  ['BIT_COUNT / LEFT_SHIFT / RIGHT_SHIFT', /\b(?:BIT_COUNT|LEFT_SHIFT|RIGHT_SHIFT|GET_BIT|SET_BIT)\s*\(/i],
];

/** Mẫu công thức nghiệp vụ không được nằm trong SQL (G3, T1, T8, M1 của đợt rà GE). */
const FORMULA_IN_SQL: [string, RegExp][] = [
  ['chia 30 ngày', /\/\s*30(?:\.0*)?\b/],
  ['nhân 30 ngày', /\*\s*30(?:\.0*)?\b/],
  ['lead time mặc định', /ISNULL\s*\(\s*\w*\.?LeadTimeDays\s*,/i],
  ['tháng 28 ngày cứng', /\/\s*28(?:\.0*)?\b/],
];

describe('file SQL trong database/', () => {
  it('có file để kiểm (schema, seed, script)', () => {
    expect(files.map(rel)).toEqual(expect.arrayContaining(['schema/PremixTrack_V3_Schema.sql', 'seed/01_cfg_System.sql']));
  });

  it.each(files.map((f) => [rel(f), f]))('%s: tiếng Việt không hỏng (G1)', (_r, f) => {
    const text = readFileSync(f, 'utf8');
    expect(text).not.toMatch(/á»|áº|Ã[\u0080-¿]|Ä‘|Æ°|�/);
  });

  it.each(files.map((f) => [rel(f), f]))('%s: không RAISERROR (G7)', (_r, f) => {
    expect(code(readFileSync(f, 'utf8'))).not.toMatch(/\bRAISERROR\b/i);
  });

  it.each(files.map((f) => [rel(f), f]))('%s: THROW nghiệp vụ chỉ dùng 50400/50401/50403/50404/50409 (G7)', (_r, f) => {
    for (const m of code(readFileSync(f, 'utf8')).matchAll(/\bTHROW\s+(\d+)/gi)) {
      expect(['50400', '50401', '50403', '50404', '50409']).toContain(m[1]);
    }
  });

  it.each(files.map((f) => [rel(f), f]))('%s: không dùng hàm chỉ có ở SQL Server 2022 (G10)', (_r, f) => {
    const text = code(readFileSync(f, 'utf8'));
    for (const [name, re] of SQL2022_ONLY) expect(text, name).not.toMatch(re);
  });

  it.each(files.map((f) => [rel(f), f]))('%s: chỉ nhắc tới database PremixTrack_V3', (_r, f) => {
    const text = code(readFileSync(f, 'utf8'));
    expect(text).not.toMatch(/\bPremixTrackDB\b|\bPremixTrack_DB\b|\bPremixTrack_LeanDB\b/i);
  });
});

describe('stored procedure (database/procedures/)', () => {
  it('bước 0 chưa có SP nghiệp vụ, hoặc mọi file đúng quy ước', () => {
    for (const f of procedureFiles) {
      const r = rel(f);
      if (r.startsWith('procedures/_types/')) continue;
      const base = path.basename(f, '.sql');
      expect(base, r).toMatch(/^usp_[A-Za-z]+_[A-Za-z0-9]+$/);
      const text = code(readFileSync(f, 'utf8'));
      expect(text, `${r}: tên trong file khác tên file`).toMatch(new RegExp(`PROCEDURE\\s+dbo\\.${base}\\b`, 'i'));
      expect(text, `${r}: thiếu BEGIN TRY`).toMatch(/BEGIN\s+TRY/i);
      expect(text, `${r}: thiếu BEGIN CATCH … THROW`).toMatch(/BEGIN\s+CATCH[\s\S]*THROW\s*;/i);
      for (const [name, re] of FORMULA_IN_SQL) expect(text, `${r}: ${name} (G3)`).not.toMatch(re);
      expect(text, `${r}: dùng GETDATE() cho ngày nghiệp vụ (G9)`).not.toMatch(/\bGETDATE\s*\(/i);
    }
  });
});

// Bảng CHỈ THÊM DÒNG: nhật ký thao tác (GV-09), nhu cầu sửa tay (BR-05a, DM-24) và lựa chọn file chốt dự báo (BR-57). Login ứng dụng chỉ có EXECUTE nên
// đường duy nhất để sửa, xóa là qua SP; test này chặn SP, seed, migration UPDATE / DELETE / TRUNCATE / MERGE các bảng đó.
export const APPEND_ONLY_TABLES = ['sys_Audit_Log', 'fact_Demand_Override', 'cfg_Forecast_Selection'] as const;

/** Câu lệnh bắt đầu một lệnh mới (không gồm SET, SELECT, WITH, FROM vì chúng có thể là một phần của UPDATE / DELETE). */
const STATEMENT_START = /\b(?:INSERT|UPDATE|DELETE|MERGE|TRUNCATE|IF|WHILE|BEGIN|END|COMMIT|ROLLBACK|EXEC|EXECUTE|DECLARE|RETURN|THROW|PRINT|CREATE|ALTER|GO)\b/gi;

/** Các lệnh UPDATE / DELETE / TRUNCATE / MERGE có nhắc tới `table` (kể cả dạng bí danh `UPDATE a … FROM dbo.<table> a`). */
export function writeStatementsTouching(sql: string, table: string): string[] {
  const text = code(sql);
  const starts = [...text.matchAll(STATEMENT_START)].map((m) => m.index ?? 0);
  const hits: string[] = [];
  starts.forEach((start, i) => {
    const stmt = text.slice(start, starts[i + 1] ?? text.length).replace(/;[\s\S]*$/, '');
    if (/^(?:UPDATE|DELETE|TRUNCATE|MERGE)\b/i.test(stmt) && new RegExp(`\\b${table}\\b`, 'i').test(stmt)) hits.push(stmt.trim());
  });
  return hits;
}

describe('bảng chỉ thêm dòng (sys_Audit_Log, fact_Demand_Override, cfg_Forecast_Selection)', () => {
  it('nhận ra sửa, xóa trực tiếp và qua bí danh; không bắt nhầm INSERT nhật ký sau UPDATE bảng khác', () => {
    expect(writeStatementsTouching('UPDATE dbo.sys_Audit_Log SET Result = 1', 'sys_Audit_Log')).toHaveLength(1);
    expect(writeStatementsTouching('DELETE FROM dbo.fact_Demand_Override WHERE OverrideID = @Id', 'fact_Demand_Override')).toHaveLength(1);
    expect(writeStatementsTouching('UPDATE a SET a.Detail = N\'x\' FROM dbo.sys_Audit_Log a WHERE a.AuditID = 1', 'sys_Audit_Log')).toHaveLength(1);
    expect(writeStatementsTouching('TRUNCATE TABLE sys_Audit_Log', 'sys_Audit_Log')).toHaveLength(1);
    const legit = `UPDATE dbo.fact_Inventory_Block SET ReleasedBy = @UserID WHERE BlockID = @BlockID
      INSERT INTO dbo.sys_Audit_Log (UserID, Action, Result) VALUES (@UserID, N'block.release', N'SUCCESS')`;
    expect(writeStatementsTouching(legit, 'sys_Audit_Log')).toEqual([]);
  });

  it.each(files.map((f) => [rel(f), f]))('%s: không UPDATE / DELETE / TRUNCATE / MERGE bảng chỉ thêm dòng', (_r, f) => {
    const sql = readFileSync(f, 'utf8');
    for (const table of APPEND_ONLY_TABLES) expect(writeStatementsTouching(sql, table), table).toEqual([]);
  });
});
