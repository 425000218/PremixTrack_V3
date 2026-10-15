// Quy tắc lưới kế hoạch giao (FEATURE-07, TASK-028): tuần Thứ 2 → CN, nhập tấn ≤ 3 số lẻ, lưu kg (BR-26c, BR-33);
// mỗi ô ngày > 0 là một dòng fact_Delivery_Plan (BR-26); dòng không PO được trùng ngày (BR-26a).
// Hàm thuần: ngày là tham số 'YYYY-MM-DD', không đọc thời gian hệ thống.
import type { ErrorDetail } from '../../../common/errors.js';
import { addDays, parseIsoDate } from '../../import/domain/dates.js';

export const DAYS_PER_WEEK = 7;
export const NOTE_MAX_LENGTH = 250;
export const PO_MAX_LENGTH = 30;
/** Trần một ô (tấn): chặn số gõ nhầm quá lớn; 999.999 tấn vẫn nằm trong DECIMAL(18,0) kg. */
export const MAX_CELL_TONS = 999_999;

/** Thứ 2 = 1 … CN = 0 (theo lịch UTC của chuỗi ngày, không phụ thuộc múi giờ máy). */
const weekday = (iso: string) => new Date(`${iso}T00:00:00Z`).getUTCDay();

export const isMonday = (iso: string) => weekday(iso) === 1;

/** Thứ 2 của tuần chứa ngày `iso` (tuần Thứ 2 → CN). */
export function mondayOf(iso: string): string {
  return addDays(iso, -((weekday(iso) + 6) % 7));
}

/** 7 ngày của tuần bắt đầu `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: DAYS_PER_WEEK }, (_, i) => addDays(monday, i));
}

/** Tấn người dùng nhập → kg nguyên; không phải số, ≤ 0, quá 3 số lẻ hoặc quá lớn → null (BR-26c). */
export function tonsToKg(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || value > MAX_CELL_TONS) return null;
  const kg = Math.round(value * 1000);
  // 1.5 * 1000 = 1500 đúng; 1.0005 * 1000 = 1000.4999… → quá 3 số lẻ. Sai số dấu phẩy động nhỏ hơn 1e-6 kg.
  return Math.abs(value * 1000 - kg) < 1e-6 ? kg : null;
}

/** kg → tấn để trả API (kg nguyên / 1000 cho đúng tới 3 số lẻ). */
export const kgToTons = (kg: number) => kg / 1000;

/** Khóa nhận diện một dòng lưới: (NM, NL, NCC, PO, ghi chú). */
export interface GridLineKey {
  factoryId: number;
  materialId: number;
  supplierId: number;
  poNumber: string | null;
  note: string | null;
}

/** Một dòng lưới: lượng kế hoạch (kg) theo 7 ngày, null = ô trống. */
export interface GridLine extends GridLineKey {
  plannedKg: (number | null)[];
}

/** Một dòng fact_Delivery_Plan (một ngày). */
export interface PlanDayRow extends GridLineKey {
  planDate: string;
  plannedKg: number;
}

export interface SaveScope {
  weekStart: string;
  factoryId?: number;
  materialId?: number;
}

export interface ParsedSave extends SaveScope {
  lines: GridLine[];
}

const positiveId = (v: unknown) => typeof v === 'number' && Number.isInteger(v) && v > 0;

/** Chuỗi tùy chọn: rỗng / null → null; sai kiểu hoặc quá dài → undefined (lỗi). */
function optionalText(v: unknown, max: number): string | null | undefined {
  if (v === undefined || v === null) return null;
  if (typeof v !== 'string') return undefined;
  const s = v.trim();
  if (s.length > max) return undefined;
  return s || null;
}

/** Body của PUT /delivery-plans → lưới đã chuẩn hóa (kg), hoặc danh sách lỗi theo trường (AC-T28.01). */
export function parseSaveBody(body: Record<string, unknown>): ParsedSave | { errors: ErrorDetail[] } {
  const errors: ErrorDetail[] = [];
  for (const k of Object.keys(body)) {
    if (!['weekStart', 'factoryId', 'materialId', 'lines'].includes(k)) errors.push({ field: k, message: 'Không có trường này' });
  }

  const weekStart = typeof body.weekStart === 'string' ? parseIsoDate(body.weekStart) : null;
  if (!weekStart) errors.push({ field: 'weekStart', message: 'Bắt buộc, dạng YYYY-MM-DD' });
  else if (!isMonday(weekStart)) errors.push({ field: 'weekStart', message: 'Phải là Thứ 2 (BR-26c)' });

  const scope: { factoryId?: number; materialId?: number } = {};
  for (const name of ['factoryId', 'materialId'] as const) {
    const v = body[name];
    if (v === undefined || v === null) continue;
    if (positiveId(v)) scope[name] = v as number;
    else errors.push({ field: name, message: 'Số nguyên dương' });
  }

  const lines: GridLine[] = [];
  if (!Array.isArray(body.lines)) {
    errors.push({ field: 'lines', message: 'Bắt buộc, mảng (có thể rỗng)' });
  } else {
    body.lines.forEach((raw, i) => {
      const at = (f: string) => `lines[${i}].${f}`;
      if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
        errors.push({ field: `lines[${i}]`, message: 'Phải là object' });
        return;
      }
      const l = raw as Record<string, unknown>;
      const before = errors.length;
      for (const k of Object.keys(l)) {
        if (!['factoryId', 'materialId', 'supplierId', 'poNumber', 'note', 'planned'].includes(k)) errors.push({ field: at(k), message: 'Không có trường này' });
      }
      for (const f of ['factoryId', 'materialId', 'supplierId']) if (!positiveId(l[f])) errors.push({ field: at(f), message: 'Bắt buộc, số nguyên dương' });
      if (scope.factoryId !== undefined && l.factoryId !== scope.factoryId) errors.push({ field: at('factoryId'), message: 'Ngoài nhà máy đang lọc' });
      if (scope.materialId !== undefined && l.materialId !== scope.materialId) errors.push({ field: at('materialId'), message: 'Ngoài nguyên liệu đang lọc' });

      const poNumber = optionalText(l.poNumber, PO_MAX_LENGTH);
      if (poNumber === undefined) errors.push({ field: at('poNumber'), message: `Chuỗi tối đa ${PO_MAX_LENGTH} ký tự` });
      const note = optionalText(l.note, NOTE_MAX_LENGTH);
      if (note === undefined) errors.push({ field: at('note'), message: `Chuỗi tối đa ${NOTE_MAX_LENGTH} ký tự` });

      const plannedKg: (number | null)[] = [];
      if (!Array.isArray(l.planned) || l.planned.length !== DAYS_PER_WEEK) {
        errors.push({ field: at('planned'), message: `Mảng ${DAYS_PER_WEEK} ô (Thứ 2 → CN), ô trống là null` });
      } else {
        let badCell = false;
        l.planned.forEach((cell, d) => {
          if (cell === null) return void plannedKg.push(null);
          const kg = tonsToKg(cell);
          if (kg === null) {
            badCell = true;
            errors.push({ field: at(`planned[${d}]`), message: 'Số tấn > 0, tối đa 3 số lẻ (BR-26c)' });
          }
          plannedKg.push(kg);
        });
        if (!badCell && plannedKg.every((v) => v === null)) errors.push({ field: at('planned'), message: 'Cần ít nhất một ngày có lượng' });
      }

      if (errors.length === before) {
        lines.push({
          factoryId: l.factoryId as number,
          materialId: l.materialId as number,
          supplierId: l.supplierId as number,
          poNumber: poNumber as string | null,
          note: note as string | null,
          plannedKg,
        });
      }
    });
  }

  if (errors.length > 0 || !weekStart) return { errors };
  return { weekStart, ...scope, lines };
}

/**
 * Lưới → các dòng ngày cần có trong CSDL. Hai dòng cùng (ngày, NM, NL, NCC, PO) có PO → trùng `UX_Plan_Key`,
 * trả `duplicates` để service báo 409 trước khi ghi (AC-T28.02). Dòng không PO được trùng (BR-26a).
 */
export function gridToRows(weekStart: string, lines: GridLine[]): { rows: PlanDayRow[]; duplicates: ErrorDetail[] } {
  const days = weekDays(weekStart);
  const rows: PlanDayRow[] = [];
  const duplicates: ErrorDetail[] = [];
  const seen = new Map<string, number>();
  lines.forEach((line, i) => {
    line.plannedKg.forEach((kg, d) => {
      if (kg === null) return;
      const key: GridLineKey = { factoryId: line.factoryId, materialId: line.materialId, supplierId: line.supplierId, poNumber: line.poNumber, note: line.note };
      if (line.poNumber !== null) {
        const k = [days[d], line.factoryId, line.materialId, line.supplierId, line.poNumber].join('|');
        const first = seen.get(k);
        if (first !== undefined) {
          duplicates.push({ field: `lines[${i}].planned[${d}]`, message: `Trùng PO ${line.poNumber} ngày ${days[d]} với dòng ${first + 1}` });
        } else {
          seen.set(k, i);
        }
      }
      rows.push({ ...key, planDate: days[d], plannedKg: kg });
    });
  });
  return { rows, duplicates };
}

const lineKey = (r: GridLineKey) => [r.factoryId, r.materialId, r.supplierId, r.poNumber ?? '', r.note ?? ''].join('|');

/**
 * Dòng CSDL của một tuần → dòng lưới: gom theo (NM, NL, NCC, PO, ghi chú); dòng không PO trùng ngày (BR-26a) xếp
 * vào dòng lưới thứ 1, 2… theo thứ tự `rows` (repository đưa theo PlanID). Thứ tự dòng lưới = lần xuất hiện đầu.
 */
export function rowsToGrid<R extends PlanDayRow>(weekStart: string, rows: R[]): Array<GridLine & { first: R }> {
  const days = weekDays(weekStart);
  const groups = new Map<string, Array<GridLine & { first: R }>>();
  const out: Array<GridLine & { first: R }> = [];
  for (const r of rows) {
    const d = days.indexOf(r.planDate);
    if (d < 0) continue;
    const k = lineKey(r);
    const group = groups.get(k) ?? [];
    groups.set(k, group);
    let line = group.find((l) => l.plannedKg[d] === null);
    if (!line) {
      line = {
        factoryId: r.factoryId,
        materialId: r.materialId,
        supplierId: r.supplierId,
        poNumber: r.poNumber,
        note: r.note,
        plannedKg: Array<number | null>(DAYS_PER_WEEK).fill(null),
        first: r,
      };
      group.push(line);
      out.push(line);
    }
    line.plannedKg[d] = r.plannedKg;
  }
  return out;
}

export interface PlanChanges {
  deletes: number[];
  updates: Array<{ planId: number; plannedKg: number; note: string | null }>;
  inserts: PlanDayRow[];
}

/**
 * So dòng đang có trong phạm vi lưu với dòng cần có → thay đổi tối thiểu. Ghép theo (ngày, NM, NL, NCC, PO); dòng
 * không PO trùng khóa ghép theo thứ tự (PlanID cũ ↔ thứ tự dòng lưới). Ghép được thì giữ dòng (giữ CreatedBy), chỉ
 * sửa lượng, ghi chú khi khác; dòng cũ thừa → xóa; dòng mới thừa → thêm.
 */
export function planChanges(existing: Array<PlanDayRow & { planId: number }>, desired: PlanDayRow[]): PlanChanges {
  const dayKey = (r: PlanDayRow) => [r.planDate, r.factoryId, r.materialId, r.supplierId, r.poNumber ?? ''].join('|');
  const buckets = new Map<string, Array<PlanDayRow & { planId: number }>>();
  for (const r of [...existing].sort((a, b) => a.planId - b.planId)) {
    const k = dayKey(r);
    buckets.set(k, [...(buckets.get(k) ?? []), r]);
  }
  const changes: PlanChanges = { deletes: [], updates: [], inserts: [] };
  for (const want of desired) {
    // Trong cùng khóa, ưu tiên dòng cũ cùng ghi chú (dòng không PO khác ghi chú), rồi dòng PlanID nhỏ nhất
    const bucket = buckets.get(dayKey(want)) ?? [];
    const at = Math.max(0, bucket.findIndex((r) => r.note === want.note));
    const old = bucket.splice(at, 1)[0];
    if (!old) changes.inserts.push(want);
    else if (old.plannedKg !== want.plannedKg || old.note !== want.note) changes.updates.push({ planId: old.planId, plannedKg: want.plannedKg, note: want.note });
  }
  for (const rest of buckets.values()) changes.deletes.push(...rest.map((r) => r.planId));
  return changes;
}

/** Một PO có tổng kế hoạch sau ngày chốt mới nhất lớn hơn còn lại ở bản PO Pending mới nhất (BR-26d). */
export interface PoPlanTotal {
  factoryId: number;
  materialId: number;
  poNumber: string;
  plannedAfterKg: number;
  remainingKg: number;
}

export const overRemaining = <T extends PoPlanTotal>(totals: T[]): T[] => totals.filter((t) => t.plannedAfterKg > t.remainingKg);
