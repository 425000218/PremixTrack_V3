// Bảng điều khiển (F05, AC-VIE-01.10, .11): "Cặp cần xử lý ngay" và "Cơ cấu mức cặp". Hàm thuần, chỉ lọc, xếp và đếm kết quả đã
// tính ở calculatePosition (BR-10): không tính lại DOI hay mức. Giao diện chỉ vẽ lại, không tự lọc, xếp hay chia % (G3).
import { ALERT_LEVELS, type AlertLevel, type DataWarning } from '../../position/domain/calculatePosition.js';

/** Số cặp tối đa trả về trong danh sách "cần xử lý ngay"; phần còn lại xem ở màn Vị thế (đã có `total`). */
export const URGENT_PAIRS_LIMIT = 30;

/** Mức cần xử lý ngay, nặng trước. */
export const URGENT_LEVELS = ['CRITICAL', 'WARNING'] as const satisfies readonly AlertLevel[];
export type UrgentLevel = (typeof URGENT_LEVELS)[number];

export interface UrgentRowInput {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  level: AlertLevel;
  doi: number | null;
  dataWarnings: readonly DataWarning[];
}

export interface UrgentPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  level: UrgentLevel;
  /** Lấy nguyên từ dòng vị thế; null nếu không có (xếp cuối trong cùng mức). */
  doi: number | null;
  dataWarnings: DataWarning[];
}

export interface UrgentPairs {
  /** Tối đa `limit` cặp: Nguy cấp trước Cảnh báo; trong mỗi mức DOI tăng dần (null cuối), rồi mã nhà máy, mã nguyên liệu. */
  items: UrgentPair[];
  /** Tổng số cặp Nguy cấp + Cảnh báo (trước khi cắt). */
  total: number;
  byLevel: Record<UrgentLevel, number>;
}

const urgentRank = (level: AlertLevel): number => (URGENT_LEVELS as readonly AlertLevel[]).indexOf(level);

const compareUrgent = (a: UrgentPair, b: UrgentPair): number =>
  urgentRank(a.level) - urgentRank(b.level) ||
  (a.doi === null ? 1 : 0) - (b.doi === null ? 1 : 0) ||
  (a.doi ?? 0) - (b.doi ?? 0) ||
  a.factoryCode.localeCompare(b.factoryCode) ||
  a.materialCode.localeCompare(b.materialCode);

export function buildUrgentPairs(rows: readonly UrgentRowInput[], limit: number = URGENT_PAIRS_LIMIT): UrgentPairs {
  const urgent: UrgentPair[] = [];
  const byLevel: Record<UrgentLevel, number> = { CRITICAL: 0, WARNING: 0 };
  for (const r of rows) {
    if (r.level !== 'CRITICAL' && r.level !== 'WARNING') continue;
    byLevel[r.level] += 1;
    urgent.push({
      factoryId: r.factoryId,
      factoryCode: r.factoryCode,
      materialId: r.materialId,
      materialCode: r.materialCode,
      materialName: r.materialName,
      level: r.level,
      doi: r.doi,
      dataWarnings: [...r.dataWarnings],
    });
  }
  urgent.sort(compareUrgent);
  return { items: urgent.slice(0, Math.max(0, limit)), total: urgent.length, byLevel };
}

export interface LevelShare {
  level: AlertLevel;
  count: number;
  /** Số nguyên 0 → 100; tổng các mức đúng 100 khi có cặp (phương pháp phần dư lớn nhất), 0 khi không có cặp. */
  percent: number;
}

/** Thứ tự hiển thị của biểu đồ cơ cấu: nặng → nhẹ, "không nhu cầu" cuối (đặc tả 5.5). */
export const SHARE_LEVEL_ORDER: readonly AlertLevel[] = ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK', 'NO_DEMAND'];

/**
 * Tỷ lệ từng mức trên tổng số cặp. Làm tròn từng mức riêng sẽ cho tổng 99 hoặc 101, nên chia phần nguyên rồi trả phần dư còn lại
 * cho mức có phần dư lớn nhất (bằng nhau thì mức đứng trước trong SHARE_LEVEL_ORDER).
 */
export function levelShares(byLevel: Record<AlertLevel, number>): LevelShare[] {
  const total = ALERT_LEVELS.reduce((t, lv) => t + byLevel[lv], 0);
  if (total === 0) return SHARE_LEVEL_ORDER.map((level) => ({ level, count: 0, percent: 0 }));
  const parts = SHARE_LEVEL_ORDER.map((level, order) => {
    const exact = (byLevel[level] * 100) / total;
    return { level, count: byLevel[level], percent: Math.floor(exact), remainder: exact - Math.floor(exact), order };
  });
  let left = 100 - parts.reduce((t, p) => t + p.percent, 0);
  const byRemainder = [...parts].sort((a, b) => b.remainder - a.remainder || a.order - b.order);
  for (const p of byRemainder) {
    if (left <= 0) break;
    p.percent += 1;
    left -= 1;
  }
  return parts.map(({ level, count, percent }) => ({ level, count, percent }));
}
