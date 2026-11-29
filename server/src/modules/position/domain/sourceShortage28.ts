// Số "Thiếu nguồn 28 ngày" ở tab Gợi ý của Đề nghị mua (US-SUP-07, Q-132 phương án B; cách tính của bản FE, TASK-045 / TASK-048 C).
// = tổng phần PO còn lại không đáp ứng nếu mọi lần giao trong C+1 … C+28 đều đủ k × U (BR-36a). PO đã hết (hoặc chia hết cho U) → số tròn chuyến;
// PO còn lẻ → số lẻ theo phần còn đó. Đây là cách tính RIÊNG của cột: BR-36 chung và số "thiếu nguồn" ở Kế hoạch giao, Vị thế,
// Danh sách cần mua giữ nguyên (Q-025). Hàm thuần; vòng duyệt nằm ở suggestDeliveries (một nơi, G3).
import { addDays } from '../../import/domain/dates.js';
import { PROJECTION_DAYS } from './projectStock.js';
import { unmetFullLotKg, type SuggestDeliveriesInput } from './suggestDeliveries.js';

/** Kg nguyên (làm tròn gần nhất, như bản FE); null khi không thiếu hoặc không có nhu cầu. Đầu vào là đầu vào đề xuất của cặp, không có E, H. */
export function sourceShortage28Kg(base: Omit<SuggestDeliveriesInput, 'earliestDate' | 'horizonDate'>): number | null {
  const c = base.snapshotDate;
  const kg = Math.round(unmetFullLotKg({ ...base, earliestDate: addDays(c, 1), horizonDate: addDays(c, PROJECTION_DAYS) }));
  return kg > 0 ? kg : null;
}
