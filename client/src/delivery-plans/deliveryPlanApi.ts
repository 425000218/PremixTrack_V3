// Gọi API Kế hoạch giao (F07): GET /delivery-plans, GET /delivery-plans/po-options, PUT /delivery-plans. Lượng là TẤN (BR-33).
// Quy tắc (tối đa 3 số lẻ, trùng PO cùng ngày, vượt PO còn lại, chống ghi đè lưới) do server kiểm; giao diện chỉ hiện lỗi và cảnh báo server trả về.
import { apiGet, apiRequest } from '../api/client';

export interface PlanLine {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  /** Tên viết tắt NCC (Q-130); null = chưa có. */
  supplierShortName: string | null;
  poNumber: string | null;
  note: string | null;
  /** Tấn theo 7 ngày Thứ 2 → CN; null = ô trống. */
  planned: (number | null)[];
  received: number[];
  short: number[];
  plannedTotal: number;
  receivedTotal: number;
  shortTotal: number;
}

export interface PlanWeek {
  weekStart: string;
  days: string[];
  /** Mốc chống ghi đè: gửi lại nguyên giá trị khi lưu. */
  lastUpdatedAt: string | null;
  lines: PlanLine[];
}

export interface PlanWarning {
  factoryCode: string;
  materialCode: string;
  poNumber: string;
  plannedAfter: number;
  remaining: number;
  snapshotDate: string;
}

export interface SaveResult {
  weekStart: string;
  lastUpdatedAt: string | null;
  changedCells: number;
  warnings: PlanWarning[];
}

export interface PoOption {
  poNumber: string;
  docType: string | null;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  remaining: number;
  createdDate: string | null;
}

export interface WeekQuery {
  /** Thứ 2; bỏ trống = tuần chứa hôm nay (server tính theo APP_TIMEZONE). */
  weekStart?: string;
  factoryId?: string;
  materialId?: string;
  supplierId?: string;
  search?: string;
}

/** Một dòng gửi lên khi lưu. */
export interface SaveLine {
  factoryId: number;
  materialId: number;
  supplierId: number;
  poNumber: string | null;
  note: string | null;
  planned: (number | null)[];
}

export function getWeek(q: WeekQuery, signal?: AbortSignal): Promise<PlanWeek> {
  const params = new URLSearchParams();
  for (const k of ['weekStart', 'factoryId', 'materialId', 'supplierId', 'search'] as const) if (q[k]) params.set(k, q[k]!);
  return apiGet<PlanWeek>(`/delivery-plans?${params}`, signal).then((r) => r.data);
}

export async function listPoOptions(factoryId: number, materialId: number, signal?: AbortSignal): Promise<PoOption[]> {
  return (await apiGet<PoOption[]>(`/delivery-plans/po-options?factoryId=${factoryId}&materialId=${materialId}`, signal)).data;
}

export async function saveWeek(input: { weekStart: string; factoryId?: number; materialId?: number; lines: SaveLine[]; lastUpdatedAt: string | null }): Promise<SaveResult> {
  return (await apiRequest<SaveResult>('PUT', '/delivery-plans', { body: input })).data;
}

/** Một lần giao đề xuất (BR-36): tấn, kèm giải thích. */
export interface SuggestedDelivery {
  date: string;
  tons: number;
  lines: { poNumber: string; supplierId: number | null; supplierCode: string | null; tons: number }[];
  milestoneDate: string;
  late: boolean;
  stockBeforeTons: number;
  needTons: number;
  dailyTons: number;
  unitTons: number;
  unitSource: 'PAIR_QTY' | 'PAIR_DAYS' | 'BULK_DEFAULT' | 'DEFAULT_DAYS';
  k: number;
  poRemainingAfterTons: number;
  stockAfterTons: number;
  doiAfter: number;
}

export interface PairSuggestion {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  deliveries: SuggestedDelivery[];
  /** Số lần giao đề xuất trước tuần đang xem (không có dòng). */
  beforeWeekCount: number;
  shortage: { fromDate: string; tons: number } | null;
}

export interface PlanSuggestions {
  weekStart: string;
  /** PAST_WEEK, NO_SNAPSHOT: không điền gì (AC-SUP-05.3). */
  status: 'OK' | 'PAST_WEEK' | 'NO_SNAPSHOT';
  message: string | null;
  snapshotDate: string | null;
  earliestDate: string | null;
  horizonDate: string;
  pairs: PairSuggestion[];
}

/** Chỉ đọc: server không ghi gì; nháp chỉ vào CSDL khi bấm Lưu (BR-36b). */
export async function getSuggestions(q: { weekStart: string; factoryId?: string; materialId?: string }): Promise<PlanSuggestions> {
  const params = new URLSearchParams({ weekStart: q.weekStart });
  if (q.factoryId) params.set('factoryId', q.factoryId);
  if (q.materialId) params.set('materialId', q.materialId);
  return (await apiGet<PlanSuggestions>(`/delivery-plans/suggestions?${params}`)).data;
}

export interface SavedSnapshot {
  /** Thư mục ngày dd-mm-yyyy. */
  folder: string;
  fileName: string;
  /** Đường dẫn tương đối trong thư mục lưu ảnh của máy chủ. */
  path: string;
}

/** Lưu MỘT ảnh "Chụp lịch" vào thư mục máy chủ (AC-DEL-02.11, quyền xem). Tên file do server dựng từ nhãn + tuần; máy chủ chưa bật → 409. */
export async function saveSnapshotImage(input: { label: string; weekStart: string; png: Blob }): Promise<SavedSnapshot> {
  const form = new FormData();
  form.set('label', input.label);
  form.set('weekStart', input.weekStart);
  form.set('file', input.png, 'snapshot.png');
  return (await apiRequest<SavedSnapshot>('POST', '/delivery-plans/snapshots', { body: form })).data;
}
