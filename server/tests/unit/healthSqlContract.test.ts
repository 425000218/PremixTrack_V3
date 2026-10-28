// Hợp đồng giữa SqlHealthRepository và dbo.usp_System_Health (Q-002, Q-N02 (a)), kiểm TĨNH (không cần CSDL), cùng các ca
// NOT_RUN / DOWN / UP của /health với ProcedureService giả. Hành vi thật của SP kiểm ở tests/db/health.db.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppClock } from '../../src/common/time/app-clock.js';
import { DatabaseNotReadyError, type DatabaseConnection } from '../../src/database/database-connection.js';
import type { ProcedureService } from '../../src/database/procedure.service.js';
import { SqlHealthRepository } from '../../src/modules/health/repositories/sql-health.repository.js';
import { GetHealthService } from '../../src/modules/health/services/get-health.service.js';

const sqlText = readFileSync(path.resolve(__dirname, '../../../database/procedures/system/usp_System_Health.sql'), 'utf8');
const noComments = sqlText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');

const db = { databaseName: 'PremixTrack_V3' } as DatabaseConnection;

function repoWith(query: (procedure: string, params?: unknown) => Promise<unknown[]>) {
  const calls: { procedure: string; params?: unknown }[] = [];
  const procedures = {
    query: async (procedure: string, params?: unknown) => {
      calls.push({ procedure, params });
      return query(procedure, params);
    },
  } as unknown as ProcedureService;
  return { repo: new SqlHealthRepository(procedures, db), calls };
}

describe('usp_System_Health (file SQL)', () => {
  it('không tham số, trả đúng hai cột DbName và CompatibilityLevel', () => {
    expect(noComments).toMatch(/CREATE\s+OR\s+ALTER\s+PROCEDURE\s+dbo\.usp_System_Health\s+AS\b/i);
    expect(noComments).not.toMatch(/@\w+/);
    expect(noComments).toMatch(/DB_NAME\(\)\s+AS\s+DbName/i);
    expect(noComments).toMatch(/AS\s+CompatibilityLevel/i);
  });

  it('chỉ đọc: không INSERT / UPDATE / DELETE / MERGE / EXEC, không so sánh với 150 trong SQL (G3)', () => {
    expect(noComments).not.toMatch(/\b(INSERT|UPDATE|DELETE|MERGE|TRUNCATE|EXEC(UTE)?)\b/i);
    expect(noComments).not.toMatch(/\b150\b/);
  });

  it('không cần quyền thêm: không EXECUTE AS', () => {
    expect(noComments).not.toMatch(/EXECUTE\s+AS/i);
  });
});

describe('SqlHealthRepository.checkDatabase', () => {
  it('UP: gọi đúng usp_System_Health không tham số, ánh xạ DbName và CompatibilityLevel', async () => {
    const { repo, calls } = repoWith(async () => [{ DbName: 'PremixTrack_V3', CompatibilityLevel: 150 }]);
    const r = await repo.checkDatabase();
    expect(calls).toEqual([{ procedure: 'usp_System_Health', params: undefined }]);
    expect(r).toMatchObject({ status: 'UP', name: 'PremixTrack_V3', compatibilityLevel: 150 });
    expect(r.responseTimeMs).toBeGreaterThanOrEqual(0);
    expect(r.reason).toBeUndefined();
  });

  it('NOT_RUN khi chưa cấu hình hoặc chưa có DB, giữ nguyên lý do', async () => {
    const { repo } = repoWith(async () => {
      throw new DatabaseNotReadyError('NOT_RUN', 'Chưa cấu hình kết nối CSDL (server/.env)');
    });
    expect(await repo.checkDatabase()).toEqual({ status: 'NOT_RUN', name: 'PremixTrack_V3', reason: 'Chưa cấu hình kết nối CSDL (server/.env)' });
  });

  it('DOWN khi không kết nối được', async () => {
    const { repo } = repoWith(async () => {
      throw new DatabaseNotReadyError('DOWN', 'Không kết nối được SQL Server (ESOCKET)');
    });
    expect(await repo.checkDatabase()).toMatchObject({ status: 'DOWN', reason: 'Không kết nối được SQL Server (ESOCKET)' });
  });

  it('DOWN khi chưa tạo SP (lỗi 2812): lý do chung, không lộ SQL, host, chuỗi kết nối', async () => {
    const { repo } = repoWith(async () => {
      throw Object.assign(new Error("Could not find stored procedure 'dbo.usp_System_Health'. (192.168.1.5)"), { code: 'EREQUEST', number: 2812 });
    });
    const r = await repo.checkDatabase();
    expect(r.status).toBe('DOWN');
    expect(r.reason).toContain('stored procedure');
    expect(JSON.stringify(r)).not.toMatch(/192\.168|Could not find|dbo\./);
  });

  it('DOWN khi lỗi khác: chỉ kèm mã lỗi, không lộ thông điệp gốc', async () => {
    const { repo } = repoWith(async () => {
      throw Object.assign(new Error('Login failed for user sa at 10.0.0.1'), { code: 'ELOGIN' });
    });
    const r = await repo.checkDatabase();
    expect(r).toEqual({ status: 'DOWN', name: 'PremixTrack_V3', reason: 'Truy vấn kiểm tra lỗi (ELOGIN)' });
  });
});

describe('GetHealthService với repository qua SP', () => {
  const clock = new AppClock({ getOrThrow: () => ({ timeZone: 'Asia/Ho_Chi_Minh' }) } as never);
  const serviceFor = (row: unknown[]) => new GetHealthService(repoWith(async () => row).repo, clock);

  it('UP khi mức tương thích 150', async () => {
    const r = await serviceFor([{ DbName: 'PremixTrack_V3', CompatibilityLevel: 150 }]).execute();
    expect(r.status).toBe('UP');
    expect(r.database).toMatchObject({ status: 'UP', compatibilityLevel: 150, compatibilityOk: true });
  });

  it('DEGRADED khi mức tương thích khác 150 (G10)', async () => {
    const r = await serviceFor([{ DbName: 'PremixTrack_V3', CompatibilityLevel: 160 }]).execute();
    expect(r.status).toBe('DEGRADED');
    expect(r.database.compatibilityOk).toBe(false);
  });
});
