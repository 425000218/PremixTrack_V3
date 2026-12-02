// Hộp "Thêm lịch giao" ngay trong chi tiết cặp (AC-POS-01.88 → .91, chủ dự án duyệt 02/12/2026). Hàm thuần: không gọi API, không đọc đồng hồ
// ("hôm nay" là tham số, lấy bằng todayIn theo APP_TIMEZONE, G9), không tính số nghiệp vụ (G3): ngày mốc, lượng đề xuất, PO còn lại đều do server trả;
// ở đây chỉ chọn số nào điền sẵn, dời ngày rơi vào Chủ nhật / quá khứ, đổi kg ↔ tấn (BR-33) và ghép một ô vào lưới tuần đúng như màn Kế hoạch giao gửi.
// Ngữ nghĩa PUT /delivery-plans (save-plan-week.service.ts, usp_DeliveryPlan_SaveWeek): gửi kèm factoryId + materialId thì phạm vi thay thế và khóa
// lạc quan (lastUpdatedAt) chỉ là tuần × cặp đó; nên hộp tải đúng tuần của cặp (GET cùng factoryId, materialId, KHÔNG lọc NCC hay ô tìm), gửi lại
// nguyên mọi dòng đã có cộng ô mới. Dòng đã có không đổi → planChanges không ghi lại; cặp khác không nằm trong phạm vi nên không bị đụng.
import { addDays, mondayOf, weekdayIndex } from '../delivery-plans/weekLink';
import type { PlanLine, SaveLine } from '../delivery-plans/deliveryPlanApi';

/** Phần của dự phóng (server trả) mà hộp cần đọc. */
export interface ProjectionLike {
  tier1: { needByDate: string | null };
  tier2: { sourceShortage: { fromDate: string; kg: number } | null };
  deliveries: { date: string; lines: { poNumber: string; kg: number }[] }[];
}

/**
 * Ngày giao mặc định: mốc "Cần hàng về trước (đã lên lịch)" server trả (BR-34a), không có thì hôm nay.
 * Chủ nhật → Thứ 7 trước đó; trước hôm nay → hôm nay; hôm nay là Chủ nhật → Thứ 2 kế tiếp (BR-36: giao Thứ 2–7).
 */
export function defaultDeliveryDate(milestone: string | null, today: string): string {
  let d = milestone ?? today;
  if (weekdayIndex(d) === 6) d = addDays(d, -1);
  if (d < today) d = today;
  if (weekdayIndex(d) === 6) d = addDays(d, 1);
  return d;
}

/** Số đề xuất (BR-36) cho hộp: ngày giao và kg, đều lấy từ dự phóng server đã trả. */
export interface SuggestedFill {
  date: string;
  kg: number;
}

/**
 * Nút "Dùng số đề xuất". Dòng PO: lần giao đề xuất đầu tiên có PO đó (ngày, kg của dòng PO đó). "PO bổ sung sau": thiếu nguồn
 * của tầng 2 (ngày bắt đầu thiếu, lượng thiếu làm tròn kg như BR-36d), ngày dời theo defaultDeliveryDate. Không có → null (nút tắt).
 */
export function suggestedFill(projection: ProjectionLike | null, poNumber: string | null, today: string): SuggestedFill | null {
  if (!projection) return null;
  if (poNumber !== null) {
    for (const d of projection.deliveries) {
      const line = d.lines.find((l) => l.poNumber === poNumber);
      if (line && line.kg > 0) return { date: d.date, kg: Math.round(line.kg) };
    }
    return null;
  }
  const s = projection.tier2.sourceShortage;
  if (!s || !(s.kg > 0)) return null;
  return { date: defaultDeliveryDate(s.fromDate, today), kg: Math.max(1, Math.round(s.kg)) };
}

/** Ô "Số kg": số nguyên dương (tấn tối đa 3 số lẻ ⇔ kg nguyên, BR-26c); sai → null. Cho phép dấu chấm / phẩy / khoảng trắng ngăn nghìn. */
export function parseKgInput(text: string): number | null {
  const t = text.trim().replace(/[\s.,]/g, '');
  if (!/^\d{1,12}$/.test(t)) return null;
  const n = Number(t);
  return n > 0 ? n : null;
}

/** kg nguyên → tấn gửi API (BR-33); kg / 1000 đúng tới 3 số lẻ. */
export const kgToTons = (kg: number): number => kg / 1000;

export interface AddCell {
  factoryId: number;
  materialId: number;
  supplierId: number;
  /** null = "PO bổ sung sau" (BR-26a: được trùng ngày). */
  poNumber: string | null;
  note: string | null;
  /** Ngày giao 'YYYY-MM-DD', phải nằm trong tuần `weekStart`. */
  date: string;
  tons: number;
}

export type MergeResult =
  | { kind: 'ok'; lines: SaveLine[] }
  /** PO đã có lịch đúng ngày đó (UX_Plan_Key, server sẽ trả 409): không gửi, báo số đang có để người dùng sửa trên Kế hoạch giao. */
  | { kind: 'conflict'; existingTons: number };

/** Tuần (Thứ 2) chứa ngày giao: hộp tải và lưu đúng tuần này. */
export const weekOfDate = (date: string): string => mondayOf(date);

/**
 * Ghép một ô vào lưới tuần của cặp vừa tải. Gửi lại NGUYÊN mọi dòng đã có (cùng NCC, PO, ghi chú, tấn) để PUT không xóa dòng nào, rồi:
 * - Dòng PO: PO đó (cùng NCC) đã có ô ngày này ở bất kỳ dòng nào → conflict; có dòng cùng NCC, PO, ghi chú → điền ô trống; không có → dòng mới.
 * - "PO bổ sung sau": dòng cùng NCC, không PO, cùng ghi chú còn trống ô ngày đó → điền; không có → dòng mới (BR-26a cho trùng ngày).
 */
export function mergeIntoWeek(weekStart: string, current: readonly Pick<PlanLine, 'factoryId' | 'materialId' | 'supplierId' | 'poNumber' | 'note' | 'planned'>[], add: AddCell): MergeResult {
  const day = Math.round((Date.parse(`${add.date}T00:00:00Z`) - Date.parse(`${weekStart}T00:00:00Z`)) / 86_400_000);
  if (day < 0 || day > 6) throw new RangeError(`date ${add.date} is outside week ${weekStart}`);
  const lines: SaveLine[] = current.map((l) => ({ factoryId: l.factoryId, materialId: l.materialId, supplierId: l.supplierId, poNumber: l.poNumber, note: l.note, planned: [...l.planned] }));
  const samePair = (l: SaveLine) => l.factoryId === add.factoryId && l.materialId === add.materialId && l.supplierId === add.supplierId && l.poNumber === add.poNumber;
  if (add.poNumber !== null) {
    const taken = lines.find((l) => samePair(l) && l.planned[day] !== null);
    if (taken) return { kind: 'conflict', existingTons: taken.planned[day] as number };
  }
  const target = lines.find((l) => samePair(l) && l.note === add.note && l.planned[day] === null);
  if (target) target.planned[day] = add.tons;
  else lines.push({ factoryId: add.factoryId, materialId: add.materialId, supplierId: add.supplierId, poNumber: add.poNumber, note: add.note, planned: Array.from({ length: 7 }, (_, d) => (d === day ? add.tons : null)) });
  return { kind: 'ok', lines };
}

/** Liên kết "Xem trên Kế hoạch giao": đúng tuần và cặp, KHÔNG có `add=1` (không tự mở hộp). */
export function planWeekPath(factoryId: number, materialId: number, date: string): string {
  const q = new URLSearchParams({ factoryId: String(factoryId), materialId: String(materialId), weekStart: mondayOf(date) });
  return `/delivery-plans?${q.toString()}`;
}

export interface PurchasePrefill {
  /** '' = để người dùng nhập. */
  qtyKg: string;
  /** '' = chưa chọn. */
  supplierId: string;
  /** '' = không ghi ngày cần. */
  needBy: string;
  source: 'SUGGESTION' | 'SHORTAGE' | 'NONE';
}

/**
 * Giá trị điền sẵn của hộp "Tạo đề nghị mua" ở chi tiết cặp (AC-POS-01.92). Mọi số do server tính:
 * 1) cặp có dòng ở Gợi ý mua (BR-25, BR-25a, `list-suggestions.service.ts`) → lượng gợi ý, NCC và ngày cần server điền sẵn;
 * 2) không có mà dự phóng báo thiếu nguồn (BR-36) → như BR-36d: lượng thiếu làm tròn kg, ngày cần = ngày bắt đầu thiếu (trước hôm nay → hôm nay),
 *    NCC mặc định của cặp (BR-27d);
 * 3) còn lại: lượng trống, NCC mặc định nếu có, ngày cần trống.
 */
export function purchasePrefill(
  suggestion: { suggestedKg: number; supplierId: number | null; needByDate: string } | null,
  shortage: { fromDate: string; kg: number } | null,
  defaultSupplierId: number | null,
  today: string,
): PurchasePrefill {
  const fallbackSupplier = defaultSupplierId === null ? '' : String(defaultSupplierId);
  if (suggestion && suggestion.suggestedKg > 0) {
    return { qtyKg: String(Math.round(suggestion.suggestedKg)), supplierId: suggestion.supplierId === null ? fallbackSupplier : String(suggestion.supplierId), needBy: suggestion.needByDate, source: 'SUGGESTION' };
  }
  if (shortage && shortage.kg > 0) {
    return { qtyKg: String(Math.max(1, Math.round(shortage.kg))), supplierId: fallbackSupplier, needBy: shortage.fromDate < today ? today : shortage.fromDate, source: 'SHORTAGE' };
  }
  return { qtyKg: '', supplierId: fallbackSupplier, needBy: '', source: 'NONE' };
}

/** Sau khi tạo đề nghị mua từ chi tiết cặp: tab "Danh sách đề nghị", tìm theo mã vừa tạo và làm nổi dòng (AC-POS-01.92, AC-SUP-07.38). */
export function purchaseRequestCreatedPath(requestId: number, requestCode: string): string {
  return `/purchase-requests?${new URLSearchParams({ tab: 'list', search: requestCode, highlight: String(requestId) }).toString()}`;
}
