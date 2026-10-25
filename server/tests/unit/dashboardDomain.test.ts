// Đáp án tính tay cho Bảng điều khiển (F05, US-VIE-01): đếm theo mức, cờ dữ liệu, tồn bị khóa, ma trận NL × NM.
// Hàm thuần summarizeByLevel / buildMatrix chỉ đếm và sắp xếp kết quả đã tính ở calculatePosition (BR-10, G3, G4).
import { describe, expect, it } from 'vitest';
import {
  buildMatrix,
  summarizeByLevel,
  type LevelRow,
  type MatrixRowInput,
} from '../../src/modules/dashboard/domain/summarizeByLevel.js';
import type { AlertLevel, DataWarning } from '../../src/modules/position/domain/calculatePosition.js';

const lv = (level: AlertLevel, dataWarnings: DataWarning[] = [], blockedKg = 0): LevelRow => ({ level, dataWarnings, blockedKg });

describe('summarizeByLevel', () => {
  it('AC-VIE-01.1: không có cặp nào → đủ 5 mức bằng 0, không có tồn bị khóa', () => {
    expect(summarizeByLevel([])).toEqual({
      total: 0,
      byLevel: { NO_DEMAND: 0, CRITICAL: 0, WARNING: 0, BALANCED: 0, OVERSTOCK: 0 },
      pairsWithWarnings: 0,
      byWarning: {},
      blocked: { pairs: 0, kg: 0 },
    });
  });

  it('AC-VIE-01.1 + AC-VIE-01.3: 5 cặp → số theo mức đúng và tổng các mức = số cặp', () => {
    const rows = [
      lv('CRITICAL'),
      lv('CRITICAL', ['MISSING_SOH']),
      lv('WARNING', ['DEMAND_OVERRIDE'], 500),
      lv('BALANCED'),
      lv('NO_DEMAND', ['MISSING_FORECAST', 'MISSING_MOVEMENT'], 250.5),
    ];
    const s = summarizeByLevel(rows);
    expect(s.total).toBe(5);
    expect(s.byLevel).toEqual({ NO_DEMAND: 1, CRITICAL: 2, WARNING: 1, BALANCED: 1, OVERSTOCK: 0 });
    expect(Object.values(s.byLevel).reduce((t, n) => t + n, 0)).toBe(rows.length);
  });

  it('AC-VIE-01.2: cờ dữ liệu không đếm cờ thông tin DEMAND_OVERRIDE; mỗi cặp đếm một lần', () => {
    const s = summarizeByLevel([
      lv('CRITICAL'),
      lv('CRITICAL', ['MISSING_SOH']),
      lv('WARNING', ['DEMAND_OVERRIDE']),
      lv('NO_DEMAND', ['MISSING_FORECAST', 'MISSING_MOVEMENT']),
    ]);
    // Cặp 2 và 4 có cờ dữ liệu; cặp 3 chỉ có cờ thông tin nên không tính.
    expect(s.pairsWithWarnings).toBe(2);
    expect(s.byWarning).toEqual({ MISSING_SOH: 1, MISSING_FORECAST: 1, MISSING_MOVEMENT: 1 });
  });

  it('AC-VIE-01.2: tồn bị khóa = số cặp có lượng khóa > 0 và tổng kg (không có tỷ lệ, Q-017)', () => {
    const s = summarizeByLevel([lv('WARNING', [], 500), lv('NO_DEMAND', [], 250.5), lv('BALANCED', [], 0)]);
    expect(s.blocked).toEqual({ pairs: 2, kg: 750.5 });
    expect(Object.keys(s.blocked).sort()).toEqual(['kg', 'pairs']);
  });
});

const cell = (
  factoryCode: string,
  materialCode: string,
  level: AlertLevel,
  doi: number | null,
  dataWarnings: DataWarning[] = [],
): MatrixRowInput => ({
  factoryId: Number(factoryCode.slice(1)),
  factoryCode,
  factoryName: null,
  materialId: Number(materialCode.slice(1)),
  materialCode,
  materialName: `NL ${materialCode}`,
  category: 'Vitamin',
  materialGroup: 'Premix',
  level,
  doi,
  dataWarnings,
  blockedKg: 0,
});

describe('buildMatrix', () => {
  const rows = [
    cell('F2', 'M1', 'BALANCED', 17.3),
    cell('F1', 'M1', 'CRITICAL', 4.2, ['FEW_ACTIVE_DAYS']),
    cell('F1', 'M2', 'OVERSTOCK', 90.4),
    cell('F1', 'M3', 'WARNING', 9.1),
    cell('F2', 'M4', 'NO_DEMAND', null),
    cell('F2', 'M0', 'CRITICAL', 0),
  ];
  const matrix = buildMatrix(rows);

  it('AC-VIE-01.1: cột nhà máy theo mã, mỗi nhà máy một lần', () => {
    expect(matrix.factories.map((f) => f.factoryCode)).toEqual(['F1', 'F2']);
  });

  it('AC-VIE-01.1: NL mức nặng nhất lên trước; cùng mức theo mã NL', () => {
    // M0 và M1 đều có CRITICAL (M1: CRITICAL ở F1 dù BALANCED ở F2); sau đó WARNING, OVERSTOCK, NO_DEMAND.
    expect(matrix.materials.map((m) => [m.materialCode, m.worstLevel])).toEqual([
      ['M0', 'CRITICAL'],
      ['M1', 'CRITICAL'],
      ['M3', 'WARNING'],
      ['M2', 'OVERSTOCK'],
      ['M4', 'NO_DEMAND'],
    ]);
  });

  it('AC-VIE-01.1: mỗi cặp một ô, giữ nguyên mức, DOI và cờ của dòng vị thế; cặp không theo dõi không có ô', () => {
    expect(matrix.cells).toHaveLength(rows.length);
    expect(matrix.cells.find((c) => c.factoryId === 1 && c.materialId === 1)).toEqual({
      factoryId: 1,
      materialId: 1,
      level: 'CRITICAL',
      doi: 4.2,
      dataWarnings: ['FEW_ACTIVE_DAYS'],
    });
    expect(matrix.cells.find((c) => c.factoryId === 2 && c.materialId === 4)).toMatchObject({ level: 'NO_DEMAND', doi: null });
    // (F2, M2) không có dòng vị thế nên không có ô.
    expect(matrix.cells.find((c) => c.factoryId === 2 && c.materialId === 2)).toBeUndefined();
  });

  it('AC-VIE-01.3: số ô = số dòng đầu vào; không có dòng thì ma trận rỗng', () => {
    expect(buildMatrix([])).toEqual({ factories: [], materials: [], cells: [] });
  });
});
