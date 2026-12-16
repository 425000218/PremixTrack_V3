// Đường dẫn đi lại giữa Bảng điều khiển, Vị thế và Kế hoạch giao cho một cặp (nhà máy, NL) (UF-09, AC-POS-01.22, AC-VIE-01.5,
// AC-SUP-06.10 → .14). Ngữ cảnh đi lại nằm trên URL, không giữ trong bộ nhớ: F5 và nút Back của trình duyệt đều đúng.
// Hàm thuần, không gọi API, không tính số nghiệp vụ (G3). Mọi tham số URL đều là dữ liệu không tin cậy: sai định dạng thì bỏ qua
// (không báo lỗi, không trắng trang). Quyền và phạm vi nhà máy do server kiểm (G5); ở đây chỉ quyết định hiện hay ẩn nút.

import { mondayOf } from '../delivery-plans/weekLink';

export interface PairIds {
  factoryId: number;
  materialId: number;
}

const POSITIVE_INT = /^[1-9]\d{0,9}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const OPEN_PARAM = /^([1-9]\d{0,9})-([1-9]\d{0,9})$/;
/** Số PO: không khoảng trắng, không ký tự điều khiển, tối đa 50 ký tự (đủ cho số PO của D365, không cho chuỗi lạ đi vào thông báo). */
const PO_NUMBER = /^[^\s\u0000-\u001f<>"'`]{1,50}$/;

/** Chuỗi số nguyên dương (id) hoặc '' nếu sai định dạng. */
export const idOrEmpty = (v: string | null | undefined): string => (v && POSITIVE_INT.test(v) ? v : '');

/** Ngày 'YYYY-MM-DD' (đúng định dạng) hoặc ''. Server vẫn kiểm ngày có nạp hay chưa. */
export const dateOrEmpty = (v: string | null | undefined): string => (v && ISO_DATE.test(v) ? v : '');

/** Giá trị `open` của URL Vị thế: `<factoryId>-<materialId>` (khớp `rowKey` của bảng). Sai định dạng thì null (AC-POS-01.22). */
export function parseOpenParam(value: string | null | undefined): PairIds | null {
  const m = value ? OPEN_PARAM.exec(value) : null;
  return m ? { factoryId: Number(m[1]), materialId: Number(m[2]) } : null;
}

export const openParamOf = (factoryId: number | string, materialId: number | string): string => `${factoryId}-${materialId}`;

/** Mục của chi tiết cặp mà URL được phép yêu cầu cuộn tới (`jump=`, AC-POS-01.110, .113): danh sách cho phép, ngoài danh sách thì bỏ. */
export const JUMP_PARAMS = ['stock', 'demand', 'projection', 'po', 'block', 'transfer', 'pending', 'transit'] as const;
export type JumpParam = (typeof JUMP_PARAMS)[number];

export const jumpOrNull = (v: string | null | undefined): JumpParam | null => (JUMP_PARAMS as readonly string[]).includes(v ?? '') ? (v as JumpParam) : null;

/** URL Vị thế sau khi đã cuộn tới mục: gỡ `jump` (dùng một lần, AC-POS-01.112), giữ các tham số khác. Null khi không có gì để gỡ. */
export function withoutJump(params: URLSearchParams): URLSearchParams | null {
  if (!params.has('jump')) return null;
  const next = new URLSearchParams(params);
  next.delete('jump');
  return next;
}

/** Ô cặp ở Bảng điều khiển (AC-VIE-01.5) và nút "Quay lại Vị thế" (AC-SUP-06.13, AC-POS-01.110): `/position?snapshotDate=…&open=…&jump=…`. */
export function positionOpenPath(snapshotDate: string | null | undefined, factoryId: number | string, materialId: number | string, jump?: JumpParam | null): string {
  const q = new URLSearchParams();
  const date = dateOrEmpty(snapshotDate);
  if (date) q.set('snapshotDate', date);
  q.set('open', openParamOf(factoryId, materialId));
  if (jump) q.set('jump', jump);
  return `/position?${q.toString()}`;
}

/**
 * Nút "+ Lịch giao" (có `po`) và "Thêm lịch giao (PO bổ sung sau)" (không `po`) ở chi tiết cặp (AC-SUP-06.10). Chỉ id và số PO đi lên URL.
 * `add=1` là tham số dùng một lần: chỉ khi có nó trang Kế hoạch giao mới tự mở hộp hoặc tô dòng, rồi gỡ đi (AC-SUP-06.15).
 */
export function deliveryPlanPath(pair: { factoryId: number | string; materialId: number | string }, po: string | null, snapshotDate: string | null | undefined): string {
  const q = new URLSearchParams();
  q.set('factoryId', String(pair.factoryId));
  q.set('materialId', String(pair.materialId));
  if (po) q.set('po', po);
  q.set('add', '1');
  q.set('from', 'position');
  const date = dateOrEmpty(snapshotDate);
  if (date) q.set('snapshotDate', date);
  return `/delivery-plans?${q.toString()}`;
}

/** Ngữ cảnh đi về mang theo từ chi tiết cặp (AC-POS-01.107, .109): cặp, ngày chốt đang xem, mục đã bấm đi. */
function originParams(q: URLSearchParams, pair: { factoryId: number | string; materialId: number | string }, snapshotDate: string | null | undefined, jump: JumpParam): void {
  q.set('factoryId', String(pair.factoryId));
  q.set('materialId', String(pair.materialId));
  q.set('from', 'position');
  const date = dateOrEmpty(snapshotDate);
  if (date) q.set('snapshotDate', date);
  q.set('jump', jump);
}

/**
 * Ngày có lịch giao trên biểu đồ hoặc bảng dự phóng → Kế hoạch giao lọc theo cặp, mở tuần chứa ngày đó (AC-POS-01.107, .108).
 * Không có `add=1`: chỉ lọc, không mở hộp "Thêm dòng", không tô dòng (AC-SUP-06.15).
 */
export function deliveryPlanDayPath(pair: { factoryId: number | string; materialId: number | string }, dayIso: string, snapshotDate: string | null | undefined): string {
  const q = new URLSearchParams();
  q.set('weekStart', mondayOf(dayIso));
  originParams(q, pair, snapshotDate, 'projection');
  return `/delivery-plans?${q.toString()}`;
}

/** "Xem tất cả TO" → Danh sách TO đã tìm sẵn mã nguyên liệu, mang ngữ cảnh cặp để quay về (AC-POS-01.109). */
export function transfersFromPairPath(search: string, pair: { factoryId: number | string; materialId: number | string }, snapshotDate: string | null | undefined): string {
  const q = new URLSearchParams({ search });
  originParams(q, pair, snapshotDate, 'transfer');
  return `/transfers?${q.toString()}`;
}

/** Số TO ở chi tiết cặp → trang chi tiết TO đó (chủ dự án chọn 16/12/2026), mang ngữ cảnh cặp để quay về đúng mục (AC-POS-01.109, .111). */
export function transferDetailFromPairPath(
  transferNumber: string,
  pair: { factoryId: number | string; materialId: number | string },
  snapshotDate: string | null | undefined,
  jump: Extract<JumpParam, 'pending' | 'transit'>,
): string {
  const q = new URLSearchParams();
  originParams(q, pair, snapshotDate, jump);
  return `/transfers/${encodeURIComponent(transferNumber)}?${q.toString()}`;
}

/** Tham số ngữ cảnh đi về cần giữ khi đổi tab ở màn Điều chuyển (AC-POS-01.111). Không vào từ Vị thế thì rỗng. */
export function originParamsOf(params: URLSearchParams): Record<string, string> {
  const link = parseDeliveryPlanLink(params);
  if (!link.fromPosition) return {};
  return {
    from: 'position',
    factoryId: link.factoryId,
    materialId: link.materialId,
    ...(link.snapshotDate ? { snapshotDate: link.snapshotDate } : {}),
    ...(link.jump ? { jump: link.jump } : {}),
  };
}

/** Tham số URL của Kế hoạch giao sau khi lọc định dạng (AC-SUP-06.11, .12). Chưa kiểm cặp có được theo dõi hay không (cần dữ liệu từ server). */
export interface DeliveryPlanLink {
  factoryId: string;
  materialId: string;
  /** Rỗng = nút chung (không có PO). */
  po: string;
  fromPosition: boolean;
  snapshotDate: string;
  /** `add=1`: được phép tự mở hộp "Thêm dòng" hoặc tô dòng một lần (AC-SUP-06.15). Không có thì chỉ lọc. */
  add: boolean;
  /** Mục chi tiết cặp để quay về (`jump=`); null khi không vào từ Vị thế hoặc giá trị ngoài danh sách. */
  jump: JumpParam | null;
}

/** Đọc tham số URL. Thiếu một trong `factoryId`, `materialId` hợp lệ thì cả cặp bị bỏ (không lọc nửa chừng); `po` sai thì coi như không có. */
export function parseDeliveryPlanLink(params: URLSearchParams): DeliveryPlanLink {
  const factoryId = idOrEmpty(params.get('factoryId'));
  const materialId = idOrEmpty(params.get('materialId'));
  const hasPair = factoryId !== '' && materialId !== '';
  const po = params.get('po')?.trim() ?? '';
  return {
    factoryId: hasPair ? factoryId : '',
    materialId: hasPair ? materialId : '',
    po: hasPair && PO_NUMBER.test(po) ? po : '',
    fromPosition: hasPair && params.get('from') === 'position',
    snapshotDate: dateOrEmpty(params.get('snapshotDate')),
    add: hasPair && params.get('add') === '1',
    jump: hasPair && params.get('from') === 'position' ? jumpOrNull(params.get('jump')) : null,
  };
}

/**
 * URL sau khi trang Kế hoạch giao xử lý xong tham số dùng một lần: gỡ `add` và `po`, giữ nguyên các tham số còn lại
 * (`factoryId`, `materialId`, `from`, `snapshotDate`). Trả null khi không có gì để gỡ (không cần đổi URL). Dùng với replace (AC-SUP-06.15).
 */
export function withoutOneShotParams(params: URLSearchParams): URLSearchParams | null {
  if (!params.has('add') && !params.has('po')) return null;
  const next = new URLSearchParams(params);
  next.delete('add');
  next.delete('po');
  return next;
}

/** Một dòng của lưới kế hoạch, chỉ các trường dùng để so khóa. */
export interface PlanLineKey {
  key: string;
  factoryId: number;
  materialId: number;
  supplierId: number;
  poNumber: string | null;
}

export interface PoChoice {
  poNumber: string;
  supplierId: number;
}

/** Việc cần làm sau khi trang tải xong lưới của cặp (AC-SUP-06.11, .12, .14). */
export type DeliveryPlanLinkAction =
  | { kind: 'none' }
  /** Đã có dòng cùng nhà máy, NL, NCC, PO trong tuần đang xem: cuộn tới và tô, không mở hộp. */
  | { kind: 'highlight'; lineKey: string }
  /** Mở hộp "Thêm dòng" điền sẵn; `missingPo` có giá trị khi số PO trong URL không còn trong danh sách PO còn lại. */
  | { kind: 'dialog'; poNumber: string; supplierId: string; missingPo: string | null };

/**
 * Quyết định hành động khi vào Kế hoạch giao bằng URL có cặp.
 * - Không có `delivery-plan.edit`: chỉ lọc, không mở hộp (AC-SUP-06.14). Không có `add=1`: cũng chỉ lọc (AC-SUP-06.15).
 * - Có `po` còn trong `poOptions`: nhà cung cấp theo PO; tuần đang xem đã có dòng cùng khóa thì tô dòng đó.
 * - Có `po` không còn: hộp mở ở "không PO" kèm `missingPo` để nêu số PO (AC-SUP-06.12).
 * - Không có `po`: hộp mở ở "không PO", nhà cung cấp để trống (không có gì để so khóa nên không bao giờ tô dòng).
 */
export function decideDeliveryPlanLinkAction(input: { canEdit: boolean; link: Pick<DeliveryPlanLink, 'po' | 'add'>; poOptions: readonly PoChoice[]; lines: readonly PlanLineKey[]; factoryId: number; materialId: number }): DeliveryPlanLinkAction {
  if (!input.canEdit || !input.link.add) return { kind: 'none' };
  const { po } = input.link;
  if (!po) return { kind: 'dialog', poNumber: '', supplierId: '', missingPo: null };
  const found = input.poOptions.find((o) => o.poNumber === po);
  if (!found) return { kind: 'dialog', poNumber: '', supplierId: '', missingPo: po };
  const existing = input.lines.find(
    (l) => l.factoryId === input.factoryId && l.materialId === input.materialId && l.supplierId === found.supplierId && l.poNumber === po,
  );
  if (existing) return { kind: 'highlight', lineKey: existing.key };
  return { kind: 'dialog', poNumber: po, supplierId: String(found.supplierId), missingPo: null };
}

/** Liên kết từ chi tiết cặp sang màn Điều chuyển, tab "Danh sách TO", đã điền sẵn ô tìm kiếm bằng mã nguyên liệu (AC-POS-01.36). */
export function transfersSearchPath(materialCode: string): string {
  return `/transfers?${new URLSearchParams({ search: materialCode }).toString()}`;
}

const SEARCH_MAX = 100; // cột @Search của usp_Transfer_List là NVARCHAR(100)

/** Chuỗi tìm kiếm từ `?search=` của màn Điều chuyển (AC-POS-01.37): bỏ ký tự điều khiển, cắt khoảng trắng đầu cuối, tối đa 100 ký tự; không có thì ''. Chỉ là tham số tìm kiếm của API, không dùng để dựng HTML hay đường dẫn. */
export function searchFromUrl(params: URLSearchParams): string {
  // eslint-disable-next-line no-control-regex
  return (params.get('search') ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, SEARCH_MAX);
}
