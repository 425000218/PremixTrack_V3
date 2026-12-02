// Hàm thuần của chế độ Tuần (thẻ theo ngày) và Tháng (lịch) của Kế hoạch giao (US-DEL-03, AC-DEL-03.1 → .14; M07).
// Không gọi API, không đọc đồng hồ ("hôm nay" truyền vào), không tính nghiệp vụ (G3): trạng thái chuyến luôn qua `tripStatus` ở planTrips.ts,
// ở đây chỉ gom, cộng số có sẵn để hiển thị, dời giá trị hai ô của nháp, và đọc/dựng tham số URL.
// Dời chuyến = đổi hai ô của nháp (chép ý `moveCell` của bản FE); ghi CSDL chỉ khi bấm "Lưu kế hoạch" (PUT /delivery-plans hiện có).
import type { PlanLine, PlanWeek, SuggestedDelivery } from './deliveryPlanApi';
import { addDays, mondayOf } from './weekLink';
import type { DraftLine } from './planDraft';
import { matchesFilter, parseCell, type ViewFilter } from './planView';
import type { Trip } from './planTrips';

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// ---------- URL: chế độ xem ----------

export type ViewMode = 'week' | 'month' | 'table';
/** Q-095 (chủ dự án duyệt 17/11/2026): không có `view` hoặc sai → Tuần. */
export const DEFAULT_VIEW: ViewMode = 'week';

export function parseViewMode(v: string | null | undefined): ViewMode {
  return v === 'week' || v === 'month' || v === 'table' ? v : DEFAULT_VIEW;
}

const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

/** `yyyy-MM` hợp lệ, hoặc tháng chứa `todayIso` (sai thì bỏ, không báo lỗi, như AC-SUP-06.12). */
export function parseMonth(v: string | null | undefined, todayIso: string): string {
  return v && YM.test(v) ? v : todayIso.slice(0, 7);
}

export function shiftMonth(ym: string, n: number): string {
  const d = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1 + n, 1));
  return d.toISOString().slice(0, 7);
}

/** Dựng tham số URL khi đổi chế độ: giữ mọi tham số khác; `month` chỉ có ở Tháng; không đụng `add`, `po` (AC-DEL-03.11). */
export function withViewParams(params: URLSearchParams, mode: ViewMode, month?: string): URLSearchParams {
  const next = new URLSearchParams(params);
  next.set('view', mode);
  if (mode === 'month' && month) next.set('month', month);
  else next.delete('month');
  return next;
}

/** Tiêu đề khối, mô tả đầu trang và nhãn vùng cuộn theo chế độ (AC-DEL-03.11): chỉ chọn khóa chữ, không đổi hành vi. `dp` là `t.deliveryPlans`. */
export function modeHeading(
  dp: { subtitle: string; grid: { title: string; scrollAria: string }; calendar: { heading: Record<'week' | 'month', { title: string; subtitle: string }> } },
  mode: ViewMode,
): { title: string; subtitle: string; scrollAria: string } {
  if (mode === 'table') return { title: dp.grid.title, subtitle: dp.subtitle, scrollAria: dp.grid.scrollAria };
  const h = dp.calendar.heading[mode];
  return { title: h.title, subtitle: h.subtitle, scrollAria: h.title };
}

// ---------- Tuần ----------

export interface DayGroup<T extends Trip = Trip> {
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  tons: number;
  trips: T[];
}

/** Chuyến của ngày `day` (0 → 6), gom theo NCC (mã tăng dần); trong nhóm theo mã NL, nhà máy, số PO (không PO trước). Tổng nhóm là cộng số có sẵn. */
export function groupDay<T extends Trip>(trips: T[], day: number): DayGroup<T>[] {
  const map = new Map<string, DayGroup<T>>();
  for (const t of trips) {
    if (t.day !== day) continue;
    const g = map.get(t.supplierCode) ?? { supplierCode: t.supplierCode, supplierName: t.supplierName, supplierShortName: t.supplierShortName, tons: 0, trips: [] };
    g.trips.push(t);
    map.set(t.supplierCode, g);
  }
  return [...map.values()]
    .map((g) => ({
      ...g,
      tons: round3(g.trips.reduce((a, t) => a + t.tons, 0)),
      trips: [...g.trips].sort((a, b) => cmp(a.materialCode, b.materialCode) || cmp(a.factoryCode, b.factoryCode) || cmp(a.poNumber ?? '', b.poNumber ?? '')),
    }))
    .sort((a, b) => cmp(a.supplierCode, b.supplierCode));
}

/**
 * Ngày đã qua (AC-DEL-03.17): ngày `iso` trước "hôm nay" của màn (`todayIn(timeZone)`, G9). Chỉ để tô màu cột, không đổi trạng thái chuyến.
 * Hai ngày đều dạng `yyyy-MM-dd` nên so chuỗi là so ngày; hôm nay không phải ngày đã qua.
 */
export const isPastDay = (iso: string, todayIso: string): boolean => iso !== '' && todayIso !== '' && iso < todayIso;

export type PoLabel = { kind: 'po'; text: string; full: string } | { kind: 'later' };

/**
 * Nhãn PO gọn cho thẻ chuyến và lưới (AC-DEL-03.17, .18). Không PO → `later` (giao diện ghi "PO bổ sung sau", như nút
 * "Thêm lịch giao (PO bổ sung sau)" của AC-SUP-06.10). Số PO bắt đầu bằng `<mã nhà máy>/` thì bỏ phần đó vì chip nhà máy đứng ngay cạnh
 * (VL2 + `VL2/PO/000013250` → VL2 + `PO/000013250`); `full` luôn giữ số đầy đủ cho `title` và trình đọc màn hình, nên không mất thông tin.
 */
export function poLabel(poNumber: string | null | undefined, factoryCode: string): PoLabel {
  const full = poNumber?.trim() ?? '';
  if (full === '') return { kind: 'later' };
  const prefix = `${factoryCode}/`;
  const rest = factoryCode !== '' && full.startsWith(prefix) ? full.slice(prefix.length) : '';
  return { kind: 'po', text: rest !== '' ? rest : full, full };
}

/** Số chuyến và tổng tấn theo từng ngày (0 → 6), chỉ cộng số hiển thị. */
export function dayCounts(trips: Trip[]): { count: number[]; tons: number[] } {
  const count = Array<number>(7).fill(0);
  const tons = Array<number>(7).fill(0);
  for (const t of trips) {
    count[t.day] += 1;
    tons[t.day] += t.tons;
  }
  return { count, tons: tons.map(round3) };
}

// ---------- Dời chuyến (AC-DEL-03.4 → .6) ----------

export interface MoveRecord {
  key: string;
  from: number;
  to: number;
  /** Giá trị hai ô và ghi chú đề xuất trước khi dời, để hoàn tác đúng hai ô. */
  prevFrom: string;
  prevTo: string;
  prevHintFrom: SuggestedDelivery | undefined;
  prevHintTo: SuggestedDelivery | undefined;
  /** Tấn đã dời (để báo "Đã dời X t"). */
  tons: number;
  /** Tấn đã nhận của ô nguồn lúc dời (Q-096: báo "Chuyến đã nhận X t; số đã nhận giữ ở ngày nhận"); 0 = không có. */
  received: number;
}

export interface MoveResult {
  rows: DraftLine[];
  record: MoveRecord;
}

/**
 * Dời số tấn của ô `from` sang ô `to` của dòng `key`: đích có số thì cộng dồn (làm tròn 3 số lẻ), nguồn để trống.
 * Trả null (không đổi gì) khi: cùng ngày, ngày ngoài 0 → 6, không có dòng, nguồn trống hoặc không phải số > 0, đích nhập dở không phải số.
 * Số đã nhận (`received`) giữ nguyên theo ngày nhận thực tế (BR-26b, Q-096).
 */
export function moveTrip(rows: DraftLine[], key: string, from: number, to: number): MoveResult | null {
  if (from === to || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from > 6 || to > 6) return null;
  const line = rows.find((r) => r.key === key);
  if (!line) return null;
  const src = parseCell(line.cells[from]);
  if (src === null || !Number.isFinite(src) || src <= 0) return null;
  const destText = line.cells[to].trim();
  const dest = destText === '' ? 0 : parseCell(destText);
  if (dest === null || !Number.isFinite(dest)) return null;
  const moved = round3(src + dest);
  const record: MoveRecord = {
    key,
    from,
    to,
    prevFrom: line.cells[from],
    prevTo: line.cells[to],
    prevHintFrom: line.hints?.[from],
    prevHintTo: line.hints?.[to],
    tons: round3(src),
    received: line.received[from] ?? 0,
  };
  const hints = line.hints ? { ...line.hints } : undefined;
  if (hints) {
    const carried = hints[from] ?? hints[to];
    delete hints[from];
    if (carried) hints[to] = carried;
  }
  const next = rows.map((r) =>
    r.key === key ? { ...r, cells: r.cells.map((c, i) => (i === from ? '' : i === to ? String(moved) : c)), ...(hints ? { hints } : {}) } : r,
  );
  return { rows: next, record };
}

/** Hoàn tác một lần dời: trả đúng hai ô (và ghi chú đề xuất của chúng) về giá trị cũ; dòng đã bị xóa thì không đổi. */
export function undoMove(rows: DraftLine[], rec: MoveRecord): DraftLine[] {
  return rows.map((r) => {
    if (r.key !== rec.key) return r;
    const cells = r.cells.map((c, i) => (i === rec.from ? rec.prevFrom : i === rec.to ? rec.prevTo : c));
    let hints = r.hints;
    if (hints || rec.prevHintFrom || rec.prevHintTo) {
      const h = { ...hints } as NonNullable<DraftLine['hints']>;
      delete h[rec.from];
      delete h[rec.to];
      if (rec.prevHintFrom) h[rec.from] = rec.prevHintFrom;
      if (rec.prevHintTo) h[rec.to] = rec.prevHintTo;
      hints = h;
    }
    return { ...r, cells, ...(hints ? { hints } : {}) };
  });
}

/** Ngày đích của "Dời sang ngày…": sáu ngày còn lại của tuần theo thứ tự cột. */
export const otherDays = (day: number): number[] => [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== day);

// ---------- Tháng ----------

/** Thứ 2 của các tuần chạm vào tháng `ym` (4 → 6 tuần), để tải dữ liệu. */
export function weeksOfMonth(ym: string): string[] {
  const first = `${ym}-01`;
  const last = addDays(`${shiftMonth(ym, 1)}-01`, -1);
  const out: string[] = [];
  for (let w = mondayOf(first); w <= last; w = addDays(w, 7)) out.push(w);
  return out;
}

/** Bậc đậm nhạt 0 → 4 (chỉ để nhìn; 0 = không có chuyến): tỉ lệ so với ngày nhiều nhất của tháng. */
export function heatLevel(value: number, max: number): 0 | 1 | 2 | 3 | 4 {
  if (!(value > 0) || !(max > 0)) return 0;
  const r = value / max;
  return r < 0.25 ? 1 : r < 0.5 ? 2 : r < 0.75 ? 3 : 4;
}

export interface MonthCell {
  iso: string;
  day: number;
  tons: number;
  trips: number;
  /** true: tuần chứa ngày này tải lỗi → không hiện số (không hiện 0 giả, AC-DEL-03.10). */
  error: boolean;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface MonthGrid {
  /** Số ô trống đầu lưới (Thứ 2 = 0). */
  lead: number;
  cells: MonthCell[];
}

const lineMatches = (l: PlanLine, f: ViewFilter): boolean => matchesFilter({ ...l, key: '', cells: l.planned.map((v) => (v === null ? '' : String(v))), short: l.short } as unknown as DraftLine, f);

/**
 * Lưới tháng từ dữ liệu ĐÃ LƯU của các tuần chạm tháng. `weeks[mondayIso]` là tuần đã tải; `null` = tải lỗi; thiếu khóa = chưa tải (coi như lỗi).
 * Chuyến = ô có số tấn > 0 (cùng định nghĩa `tripsFromSaved`); lọc NCC và Tìm theo bộ lọc chung của trang.
 */
export function monthGrid(ym: string, weeks: Record<string, PlanWeek | null | undefined>, filter: ViewFilter): MonthGrid {
  const first = `${ym}-01`;
  const lastDay = new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  const lead = (new Date(`${first}T00:00:00Z`).getUTCDay() + 6) % 7;
  const raw = Array.from({ length: lastDay }, (_, i) => {
    const iso = addDays(first, i);
    const week = weeks[mondayOf(iso)];
    const d = (new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7;
    if (!week) return { iso, day: i + 1, tons: 0, trips: 0, error: true };
    let tons = 0;
    let trips = 0;
    for (const l of week.lines) {
      if (!lineMatches(l, filter)) continue;
      const v = l.planned[d];
      if (v !== null && v !== undefined && v > 0) {
        tons += v;
        trips += 1;
      }
    }
    return { iso, day: i + 1, tons: round3(tons), trips, error: false };
  });
  const max = Math.max(0, ...raw.filter((c) => !c.error).map((c) => c.tons));
  return { lead, cells: raw.map((c) => ({ ...c, level: heatLevel(c.tons, max) })) };
}
