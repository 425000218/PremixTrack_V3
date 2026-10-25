// Chốt useUTC: true cho pool của ứng dụng. TypeORM đặt useUTC = false nếu không thấy giá trị thật, làm cột DATE lệch một ngày
// và DATETIME2 (UTC) lệch giờ trên máy múi giờ +7 (lỗi gặp khi nạp thật bước 5: cảnh báo POR_EQ_RECEIVE sai vì ngày chốt trước lệch một ngày).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { dateOnly, instant } from '../../src/modules/import/repositories/tvp.js';

describe('múi giờ của pool CSDL', () => {
  it('database.module.ts đặt useUTC: true cho TypeORM (nếu không, TypeORM ép false)', () => {
    const text = readFileSync(path.resolve(__dirname, '../../src/database/database.module.ts'), 'utf8');
    expect(text).toMatch(/options:\s*\{[^}]*useUTC:\s*true/);
  });

  it('dateOnly, instant đọc Date của driver theo UTC (useUTC = true): DATE → nửa đêm UTC, DATETIME2 → mốc UTC', () => {
    expect(dateOnly(new Date('2026-10-21T00:00:00.000Z'))).toBe('2026-10-21');
    expect(dateOnly('2026-10-21')).toBe('2026-10-21');
    expect(dateOnly(null)).toBeNull();
    expect(instant(new Date('2026-10-25T13:43:54.000Z'))).toBe('2026-10-25T13:43:54.000Z');
  });
});
