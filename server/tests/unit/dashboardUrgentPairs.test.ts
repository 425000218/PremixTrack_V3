// Đáp án tính tay cho "Cặp cần xử lý ngay" và "Cơ cấu mức cặp" của Bảng điều khiển (AC-VIE-01.10, AC-VIE-01.11, G3, G4).
// Hàm thuần buildUrgentPairs / levelShares chỉ lọc, xếp, đếm kết quả đã tính ở calculatePosition; không tính lại DOI hay mức.
import { describe, expect, it } from 'vitest';
import {
  buildUrgentPairs,
  levelShares,
  URGENT_PAIRS_LIMIT,
  type UrgentRowInput,
} from '../../src/modules/dashboard/domain/urgentPairs.js';
import type { AlertLevel, DataWarning } from '../../src/modules/position/domain/calculatePosition.js';

const row = (materialCode: string, factoryCode: string, level: AlertLevel, doi: number | null, dataWarnings: DataWarning[] = []): UrgentRowInput => ({
  factoryId: factoryCode.charCodeAt(0),
  factoryCode,
  materialId: materialCode.charCodeAt(0),
  materialCode,
  materialName: `Tên ${materialCode}`,
  level,
  doi,
  dataWarnings,
});

describe('buildUrgentPairs', () => {
  const rows = [
    row('A', 'BD', 'CRITICAL', 5),
    row('B', 'DN', 'CRITICAL', 2),
    row('C', 'BD', 'CRITICAL', null),
    row('D', 'HG', 'WARNING', 1, ['PO_LATE_RECEIPT']),
    row('E', 'BD', 'BALANCED', 0.5),
    row('F', 'BD', 'CRITICAL', 2),
    row('G', 'BD', 'OVERSTOCK', 99),
    row('H', 'VL2', 'NO_DEMAND', null),
  ];

  it('AC-VIE-01.10: chỉ Nguy cấp và Cảnh báo; Nguy cấp trước; DOI tăng dần, null cuối; hòa DOI thì mã nhà máy', () => {
    const u = buildUrgentPairs(rows);
    // Nguy cấp: F (BD, 2), B (DN, 2), A (BD, 5), C (null); rồi Cảnh báo: D (1) dù DOI nhỏ hơn.
    expect(u.items.map((p) => p.materialCode)).toEqual(['F', 'B', 'A', 'C', 'D']);
    expect(u.total).toBe(5);
    expect(u.byLevel).toEqual({ CRITICAL: 4, WARNING: 1 });
    expect(u.items[4]).toMatchObject({ level: 'WARNING', doi: 1, factoryCode: 'HG', dataWarnings: ['PO_LATE_RECEIPT'] });
  });

  it('AC-VIE-01.10: cắt theo giới hạn nhưng total và byLevel vẫn là số trước khi cắt', () => {
    const u = buildUrgentPairs(rows, 3);
    expect(u.items.map((p) => p.materialCode)).toEqual(['F', 'B', 'A']);
    expect(u.total).toBe(5);
    expect(u.byLevel).toEqual({ CRITICAL: 4, WARNING: 1 });
    expect(buildUrgentPairs(rows, 0).items).toEqual([]);
  });

  it('AC-VIE-01.10: giới hạn mặc định 30; không có cặp nào → danh sách rỗng, đếm 0', () => {
    const many = Array.from({ length: 40 }, (_, i) => row(`M${String(i).padStart(2, '0')}`, 'BD', 'CRITICAL', i));
    const u = buildUrgentPairs(many);
    expect(URGENT_PAIRS_LIMIT).toBe(30);
    expect(u.items).toHaveLength(30);
    expect(u.items[0].doi).toBe(0);
    expect(u.total).toBe(40);
    expect(buildUrgentPairs([row('E', 'BD', 'BALANCED', 3)])).toEqual({ items: [], total: 0, byLevel: { CRITICAL: 0, WARNING: 0 } });
    expect(buildUrgentPairs([])).toEqual({ items: [], total: 0, byLevel: { CRITICAL: 0, WARNING: 0 } });
  });

  it('AC-VIE-01.10: không sửa mảng đầu vào và sao chép mảng cờ', () => {
    const input = [row('B', 'DN', 'CRITICAL', 2, ['MISSING_SOH']), row('A', 'BD', 'CRITICAL', 1)];
    const copy = structuredClone(input);
    const u = buildUrgentPairs(input);
    expect(input).toEqual(copy);
    expect(u.items[1].dataWarnings).not.toBe(input[0].dataWarnings);
  });
});

describe('levelShares', () => {
  const counts = (c: number, w: number, b: number, o: number, n: number) => ({ CRITICAL: c, WARNING: w, BALANCED: b, OVERSTOCK: o, NO_DEMAND: n });

  it('AC-VIE-01.11: 72 cặp (6, 7, 46, 6, 7) → 8, 10, 64, 8, 10 %, tổng đúng 100 (phần dư lớn nhất)', () => {
    // Chính xác: 8,33 / 9,72 / 63,89 / 8,33 / 9,72; phần nguyên 8+9+63+8+9 = 97, dư 3 → Cân bằng (0,89), Cảnh báo (0,72), Không nhu cầu (0,72).
    const s = levelShares(counts(6, 7, 46, 6, 7));
    expect(s.map((x) => [x.level, x.count, x.percent])).toEqual([
      ['CRITICAL', 6, 8],
      ['WARNING', 7, 10],
      ['BALANCED', 46, 64],
      ['OVERSTOCK', 6, 8],
      ['NO_DEMAND', 7, 10],
    ]);
    expect(s.reduce((t, x) => t + x.percent, 0)).toBe(100);
  });

  it('AC-VIE-01.11: phần dư bằng nhau thì mức nặng hơn được trước: 1, 1, 1, 0, 0 → 34, 33, 33, 0, 0', () => {
    expect(levelShares(counts(1, 1, 1, 0, 0)).map((x) => x.percent)).toEqual([34, 33, 33, 0, 0]);
  });

  it('AC-VIE-01.11: chia hết thì giữ nguyên (10 cặp: 4, 1, 2, 2, 1 → 40, 10, 20, 20, 10)', () => {
    expect(levelShares(counts(4, 1, 2, 2, 1)).map((x) => x.percent)).toEqual([40, 10, 20, 20, 10]);
  });

  it('AC-VIE-01.11: không có cặp nào → đủ 5 mức, đều 0, không chia cho 0', () => {
    const s = levelShares(counts(0, 0, 0, 0, 0));
    expect(s).toHaveLength(5);
    expect(s.every((x) => x.count === 0 && x.percent === 0)).toBe(true);
  });

  it('AC-VIE-01.11: một mức chiếm hết → 100 %', () => {
    expect(levelShares(counts(0, 0, 9, 0, 0)).map((x) => x.percent)).toEqual([0, 0, 100, 0, 0]);
  });

  it('AC-VIE-01.11: mọi tổ hợp nhỏ đều cho tổng 100 và không mức nào lệch quá 1 so với giá trị chính xác', () => {
    for (let a = 0; a <= 4; a++)
      for (let b = 0; b <= 4; b++)
        for (let c = 0; c <= 4; c++)
          for (let d = 0; d <= 3; d++) {
            const n = a + b + c + d + 2;
            const s = levelShares(counts(a, b, c, d, 2));
            expect(s.reduce((t, x) => t + x.percent, 0)).toBe(100);
            for (const x of s) expect(Math.abs(x.percent - (x.count * 100) / n)).toBeLessThan(1);
          }
  });
});
