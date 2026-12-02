// Phần "nhìn" của lưới Kế hoạch giao (Q-062, chủ dự án chốt 04/11/2026): hàm thuần, không gọi API, không đọc đồng hồ ngoài `todayIn`.
// Nguyên tắc: nháp (DraftLine[]) LUÔN giữ đủ dòng của phạm vi lưu (Tuần + Nhà máy + Nguyên liệu). Lọc NCC và ô Tìm chỉ ẨN bớt dòng khi vẽ;
// nút Lưu vẫn gửi đủ dòng (buildSaveLines nhận cả nháp) nên dòng ẩn không bị `usp_DeliveryPlan_SaveWeek` xóa nhầm. Không có công thức nghiệp vụ ở đây (G3):
// chỉ lọc, cộng tổng hiển thị và đếm ô đã đổi.
import type { PlanWarning, SaveLine } from './deliveryPlanApi';
import type { DraftLine } from './planDraft';

/** Trạng thái giao của một dòng theo TỔNG TUẦN (BR-26b): chưa nhận gì / nhận một phần / nhận đủ kế hoạch. */
export type DeliveryState = 'none' | 'partial' | 'full';

export interface ViewFilter {
  /** '' = mọi NCC. */
  supplierId: string;
  /** Chuỗi người dùng gõ; rỗng = không tìm. */
  search: string;
  /** '' hoặc không có = mọi trạng thái giao (AC-DEL-03.28). */
  delivery?: DeliveryState | '';
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Trạng thái giao theo tổng tuần của một dòng (AC-DEL-03.28). Cùng thứ tự so sánh với `tripStatus` của một chuyến (đã nhận ≥ kế hoạch → đủ,
 * > 0 → một phần), nhưng áp lên tổng tuần nên bù trừ lệch ngày (BR-26b). Số đã nhận là số server trả; đây chỉ là cách phân loại (G3).
 */
export function deliveryState(plannedTons: number, receivedTons: number): DeliveryState {
  const planned = round3(plannedTons);
  const received = round3(receivedTons);
  if (received <= 0) return 'none';
  return received >= planned ? 'full' : 'partial';
}

/** Trạng thái giao của một dòng nháp: kế hoạch = tổng các ô đang nhập, đã nhận = tổng server trả; dòng chưa lưu (short = null) luôn là "chưa giao". */
export function lineDeliveryState(line: Pick<DraftLine, 'cells' | 'received' | 'short'>): DeliveryState {
  if (line.short === null) return 'none';
  const planned = line.cells.reduce((s, c) => {
    const v = parseCell(c);
    return s + (v === null || Number.isNaN(v) ? 0 : v);
  }, 0);
  return deliveryState(planned, line.received.reduce((s, v) => s + v, 0));
}

/** Bỏ dấu, hạ chữ thường (đ → d) để "tim" khớp "Tìm" như tìm ở server (không phân biệt hoa thường, dấu). */
const COMBINING = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');
export const normalizeText = (s: string) => s.normalize('NFD').replace(COMBINING, '').replaceAll(String.fromCharCode(0x111), 'd').replaceAll(String.fromCharCode(0x110), 'D').toLowerCase();

export const isFiltering = (f: ViewFilter) => f.supplierId !== '' || f.search.trim() !== '' || (f.delivery ?? '') !== '';

/**
 * Dòng có hiện khi lọc không. Dòng mới chưa lưu (`short === null`: dòng "Thêm dòng" hoặc dòng nháp "Đề xuất") LUÔN hiện, kẻo người dùng vừa thêm
 * mà không thấy dòng đâu. Tìm khớp mã/tên NL, mã nhà máy, mã/tên NCC, số PO, ghi chú.
 */
export function matchesFilter(line: DraftLine, f: ViewFilter): boolean {
  if (line.short === null) return true;
  if (f.supplierId !== '' && String(line.supplierId) !== f.supplierId) return false;
  if ((f.delivery ?? '') !== '' && lineDeliveryState(line) !== f.delivery) return false;
  const q = normalizeText(f.search.trim());
  if (q === '') return true;
  const hay = [line.factoryCode, line.materialCode, line.materialName, line.supplierCode, line.supplierName, line.poNumber ?? '', line.note ?? ''];
  return hay.some((h) => normalizeText(h).includes(q));
}

export interface ViewSummary {
  /** Dòng đang hiện / tổng dòng của nháp. */
  shown: number;
  total: number;
  hidden: number;
}

export function visibleLines(draft: DraftLine[], f: ViewFilter): { rows: DraftLine[]; summary: ViewSummary } {
  const rows = isFiltering(f) ? draft.filter((l) => matchesFilter(l, f)) : draft;
  return { rows, summary: { shown: rows.length, total: draft.length, hidden: draft.length - rows.length } };
}

/** Số tấn người dùng gõ: '' → null (ô trống); dấu phẩy thập phân chấp nhận; không phải số → NaN (chặn trước khi gửi). */
export function parseCell(text: string): number | null {
  const s = text.trim().replace(',', '.');
  return s === '' ? null : Number(s);
}

export interface SaveBuild {
  /** Dòng gửi lên, theo thứ tự nháp; `draft` để dò lỗi theo chỉ số dòng server trả về. */
  sent: { draft: DraftLine; line: SaveLine }[];
  /** "khóa dòng:ngày" của ô không phải số. */
  invalidCells: Set<string>;
}

/**
 * Dựng danh sách dòng gửi khi Lưu từ TOÀN BỘ nháp (kể cả dòng đang bị lọc ẩn). Dòng không còn ô nào có lượng = người dùng đã xóa hết,
 * không gửi (server xóa dòng cũ không còn trong lưới).
 */
export function buildSaveLines(draft: DraftLine[]): SaveBuild {
  const invalidCells = new Set<string>();
  const sent: SaveBuild['sent'] = [];
  for (const d of draft) {
    const planned = d.cells.map(parseCell);
    planned.forEach((v, i) => {
      if (v !== null && Number.isNaN(v)) invalidCells.add(`${d.key}:${i}`);
    });
    if (planned.every((v) => v === null)) continue;
    sent.push({ draft: d, line: { factoryId: d.factoryId, materialId: d.materialId, supplierId: d.supplierId, poNumber: d.poNumber, note: normalizeNote(d.note), planned } });
  }
  return { sent, invalidCells };
}

/** Giá trị ô lúc tải xong, theo khóa dòng: để biết ô nào đã sửa dở. */
export type Baseline = Record<string, string[]>;

export const toBaseline = (lines: DraftLine[]): Baseline => Object.fromEntries(lines.map((l) => [l.key, l.cells]));

/** Chuẩn hóa để so ô: '1' và '1.000' là một số; chuỗi không phải số giữ nguyên để vẫn báo là đã đổi. */
const cellValue = (c: string) => {
  const v = parseCell(c);
  return v === null ? '' : Number.isNaN(v) ? c.trim() : String(v);
};

/** Ô (dòng, ngày) này có khác lúc tải không. Dòng mới (không có trong baseline) tính là đổi khi ô có số. */
export function cellChanged(baseline: Baseline, key: string, day: number, value: string): boolean {
  return cellValue(baseline[key]?.[day] ?? '') !== cellValue(value);
}

/** Số ô đã đổi so với lúc tải (kể cả ô của dòng bị xóa hoặc đang ẩn): hiện trên nút Lưu. */
export function countChangedCells(draft: DraftLine[], baseline: Baseline): number {
  let n = 0;
  const seen = new Set<string>();
  for (const l of draft) {
    seen.add(l.key);
    l.cells.forEach((c, d) => {
      if (cellChanged(baseline, l.key, d, c)) n += 1;
    });
  }
  for (const [key, cells] of Object.entries(baseline)) {
    if (!seen.has(key)) n += cells.filter((c) => cellValue(c) !== '').length;
  }
  return n;
}

/** Tổng hiển thị theo ngày (kế hoạch gõ và đã nhận) cho các dòng đang hiện. Chỉ cộng số có sẵn, không suy ra tồn hay lịch (G3). */
export function dayTotals(rows: DraftLine[]): { planned: number[]; received: number[] } {
  const planned = Array<number>(7).fill(0);
  const received = Array<number>(7).fill(0);
  for (const l of rows) {
    l.cells.forEach((c, d) => {
      const v = parseCell(c);
      planned[d] += v === null || Number.isNaN(v) ? 0 : v;
    });
    l.received.forEach((v, d) => {
      received[d] += v;
    });
  }
  return { planned, received };
}

/** Ngày hôm nay (YYYY-MM-DD) theo múi giờ của người dùng (APP_TIMEZONE), chỉ để tô cột; `now` truyền vào để test. */
export function todayIn(timeZone: string, now: Date = new Date()): string {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now);
  const get = (type: string) => p.find((x) => x.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Khóa gộp theo (nhà máy, nguyên liệu, PO): cùng khóa với cảnh báo "vượt PO còn lại" server trả về. */
export const warningKey = (factoryCode: string, materialCode: string, poNumber: string | null) => `${factoryCode}|${materialCode}|${poNumber ?? ''}`;

/** Khóa của các dòng có ít nhất một ô đổi so với lúc tải (tính TRƯỚC khi Lưu: sau Lưu lưới tải lại nên mất dấu). Chỉ để đánh dấu cảnh báo, không đổi dữ liệu gửi. */
export function editedWarningKeys(draft: DraftLine[], baseline: Baseline): Set<string> {
  const keys = new Set<string>();
  for (const l of draft) {
    if (l.cells.some((c, d) => cellChanged(baseline, l.key, d, c))) keys.add(warningKey(l.factoryCode, l.materialCode, l.poNumber));
  }
  return keys;
}

/** Danh tính nghiệp vụ của một ô (dòng + ngày): còn nguyên sau khi lưới tải lại, khác khóa dòng của nháp (đánh lại sau mỗi lần tải). */
const cellIdentity = (l: DraftLine, day: number) => `${l.factoryId}|${l.materialId}|${l.supplierId}|${l.poNumber ?? ''}|${day}`;

/** Ô đã đổi so với lúc tải, theo danh tính nghiệp vụ (tính TRƯỚC khi Lưu). Chỉ để tô sáng sau khi lưu (AC-DEL-03.22), không đổi dữ liệu gửi. */
export function editedCellIds(draft: DraftLine[], baseline: Baseline): Set<string> {
  const ids = new Set<string>();
  for (const l of draft) {
    l.cells.forEach((c, d) => {
      if (cellChanged(baseline, l.key, d, c)) ids.add(cellIdentity(l, d));
    });
  }
  return ids;
}

/** Khóa "khóa dòng:ngày" của lưới VỪA TẢI ứng với các ô đã lưu (kể cả ô vừa xóa số mà dòng vẫn còn). */
export function savedCellKeys(rows: DraftLine[], saved: ReadonlySet<string>): Set<string> {
  const keys = new Set<string>();
  for (const l of rows) {
    l.cells.forEach((_, d) => {
      if (saved.has(cellIdentity(l, d))) keys.add(`${l.key}:${d}`);
    });
  }
  return keys;
}

export interface OrderedWarnings {
  /** Cảnh báo thuộc dòng vừa sửa xếp trước; trong mỗi nhóm giữ thứ tự server trả về. */
  items: { warning: PlanWarning; edited: boolean }[];
  editedCount: number;
}

export function orderWarnings(warnings: PlanWarning[], edited: Set<string>): OrderedWarnings {
  const items = warnings.map((warning) => ({ warning, edited: edited.has(warningKey(warning.factoryCode, warning.materialCode, warning.poNumber)) }));
  const first = items.filter((i) => i.edited);
  return { items: [...first, ...items.filter((i) => !i.edited)], editedCount: first.length };
}

/** Độ dài tối đa ghi chú (cột `fact_Delivery_Plan.Note` NVARCHAR(250); server cũng kiểm). */
export const NOTE_MAX = 250;

/** Chuẩn hóa ghi chú như server (`optionalText`): cắt khoảng trắng hai đầu, rỗng → null. */
export const normalizeNote = (s: string | null | undefined): string | null => {
  const v = (s ?? '').trim();
  return v === '' ? null : v;
};

/** Ghi chú của từng dòng lúc tải, theo khóa dòng: để biết ghi chú nào đã sửa dở (AC-DEL-03.29). */
export type NoteBaseline = Record<string, string | null>;

export const toNoteBaseline = (lines: DraftLine[]): NoteBaseline => Object.fromEntries(lines.map((l) => [l.key, normalizeNote(l.note)]));

/** Ghi chú của dòng này có khác lúc tải không. Dòng mới (không có trong baseline) không tính: chưa có "lúc tải" để so. */
export function noteChanged(noteBaseline: NoteBaseline, line: Pick<DraftLine, 'key' | 'note'>): boolean {
  return line.key in noteBaseline && noteBaseline[line.key] !== normalizeNote(line.note);
}

/** Số dòng đã đổi ghi chú so với lúc tải: mỗi dòng tính một "ô" cộng vào số trên nút Lưu (cùng luồng Lưu kế hoạch với ô số). */
export const countChangedNotes = (draft: DraftLine[], noteBaseline: NoteBaseline): number => draft.filter((l) => noteChanged(noteBaseline, l)).length;
