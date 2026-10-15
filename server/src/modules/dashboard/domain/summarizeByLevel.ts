// Tóm tắt kết quả vị thế cho bảng điều khiển (FEATURE-05): đếm theo mức, đếm cờ dữ liệu, dựng ma trận NM × NL.
// Chỉ đếm và sắp xếp kết quả đã tính ở calculatePosition; không tính lại DOI hay mức (AC-04.06). Hàm thuần.
import { ALERT_LEVELS, INFO_FLAGS, type AlertLevel, type DataWarning } from '../../position/domain/calculatePosition.js';

export interface LevelRow {
  level: AlertLevel;
  dataWarnings: readonly DataWarning[];
  /** Lượng bị khóa hiệu lực tại ngày chốt (BR-04), lấy nguyên từ dòng vị thế. */
  blockedKg: number;
}

export interface LevelSummary {
  /** Số cặp sau khi lọc = tổng các mức. */
  total: number;
  /** Đủ 5 mức, mức không có cặp nào là 0. */
  byLevel: Record<AlertLevel, number>;
  /** Số cặp có ít nhất một cờ dữ liệu (không tính cờ chỉ để biết, INFO_FLAGS). */
  pairsWithWarnings: number;
  /** Số cặp theo từng cờ (chỉ cờ có xuất hiện). */
  byWarning: Partial<Record<DataWarning, number>>;
  /** Tồn bị khóa (TASK-027): số cặp có lượng khóa > 0 và tổng kg khóa. */
  blocked: { pairs: number; kg: number };
}

export function summarizeByLevel(rows: readonly LevelRow[]): LevelSummary {
  const byLevel = Object.fromEntries(ALERT_LEVELS.map((lv) => [lv, 0])) as Record<AlertLevel, number>;
  const byWarning: Partial<Record<DataWarning, number>> = {};
  let pairsWithWarnings = 0;
  const blocked = { pairs: 0, kg: 0 };
  for (const r of rows) {
    byLevel[r.level] += 1;
    // Cờ chỉ để biết (nhu cầu sửa tay) không tính là cảnh báo dữ liệu
    const problems = new Set(r.dataWarnings.filter((w) => !INFO_FLAGS.includes(w)));
    if (problems.size > 0) pairsWithWarnings += 1;
    for (const w of problems) byWarning[w] = (byWarning[w] ?? 0) + 1;
    if (r.blockedKg > 0) {
      blocked.pairs += 1;
      blocked.kg += r.blockedKg;
    }
  }
  return { total: rows.length, byLevel, pairsWithWarnings, byWarning, blocked };
}

export interface MatrixRowInput extends LevelRow {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  doi: number | null;
}

export interface MatrixFactory {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
}

export interface MatrixMaterial {
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  /** Mức nặng nhất của NL trên các nhà máy đang hiện (theo LEVEL_SEVERITY). */
  worstLevel: AlertLevel;
}

export interface MatrixCell {
  factoryId: number;
  materialId: number;
  level: AlertLevel;
  doi: number | null;
  dataWarnings: DataWarning[];
}

export interface DashboardMatrix {
  factories: MatrixFactory[];
  materials: MatrixMaterial[];
  /** Một ô cho mỗi cặp đang theo dõi; cặp không có ô = không theo dõi. */
  cells: MatrixCell[];
}

/** Thứ tự nặng → nhẹ để chọn mức nặng nhất của một NL và xếp dòng ma trận (chủ dự án chốt 10/10/2026). */
export const LEVEL_SEVERITY: readonly AlertLevel[] = ['CRITICAL', 'WARNING', 'OVERSTOCK', 'BALANCED', 'NO_DEMAND'];

const rank = (lv: AlertLevel) => LEVEL_SEVERITY.indexOf(lv);

/** NL nặng nhất lên trước; cùng mức thì theo mã NL. */
function compareMaterials(a: MatrixMaterial, b: MatrixMaterial): number {
  return rank(a.worstLevel) - rank(b.worstLevel) || a.materialCode.localeCompare(b.materialCode);
}

/** Các nhà máy có trong danh sách dòng, mỗi nhà máy một lần, theo mã. */
export function listFactories(rows: readonly MatrixFactory[]): MatrixFactory[] {
  const factories = new Map<number, MatrixFactory>();
  for (const r of rows) {
    if (!factories.has(r.factoryId)) {
      factories.set(r.factoryId, { factoryId: r.factoryId, factoryCode: r.factoryCode, factoryName: r.factoryName });
    }
  }
  return [...factories.values()].sort((a, b) => a.factoryCode.localeCompare(b.factoryCode));
}

export function buildMatrix(rows: readonly MatrixRowInput[]): DashboardMatrix {
  const materials = new Map<number, MatrixMaterial>();
  const cells: MatrixCell[] = [];
  for (const r of rows) {
    const m = materials.get(r.materialId);
    if (!m) {
      materials.set(r.materialId, {
        materialId: r.materialId,
        materialCode: r.materialCode,
        materialName: r.materialName,
        category: r.category,
        materialGroup: r.materialGroup,
        worstLevel: r.level,
      });
    } else if (rank(r.level) < rank(m.worstLevel)) {
      m.worstLevel = r.level;
    }
    cells.push({ factoryId: r.factoryId, materialId: r.materialId, level: r.level, doi: r.doi, dataWarnings: [...r.dataWarnings] });
  }
  return {
    factories: listFactories(rows),
    materials: [...materials.values()].sort(compareMaterials),
    cells,
  };
}
