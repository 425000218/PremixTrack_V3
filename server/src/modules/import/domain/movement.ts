// Quy tắc dòng Inventory Movement (BR-02, BR-15a, BR-21, BR-21a, BR-22a, Q-023). Hàm thuần.
// Lưu NGUYÊN số lũy kế từ đầu tháng (MTD); số từng ngày tính ở position/domain/dailyMovement.ts.
import { roundKg } from './quantity.js';
import { pairKey, type ReferenceData } from './referenceData.js';
import type { RowIssue } from './rowIssue.js';

/** Các cột số của file, theo đúng tên cột (đã trim). */
export const MOVEMENT_QTY_COLUMNS = {
  begin: 'Begin Onhand Qty',
  receive: 'Qty Receive',
  wipIssue: 'Wip Issue Qty',
  transferIn: 'Transfer In Qty',
  transferOut: 'Transfer Out Qty',
  adjust: 'Adjust Qty',
  closed: 'Closed Onhand Qty',
} as const;

export type MovementQtyField = keyof typeof MOVEMENT_QTY_COLUMNS;
export type MovementQuantities = Record<MovementQtyField, number>;

/** Cột được phép âm: chỉ điều chỉnh (CHECK CK_Mov_Qty). */
const MAY_BE_NEGATIVE: readonly MovementQtyField[] = ['adjust'];

export interface MovementRow {
  sheet: string;
  row: number;
  orgCode: string;
  materialCode: string;
  uom: string;
  qty: MovementQuantities;
}

export interface MovementRecord {
  factoryId: number;
  materialId: number;
  /** Số MTD đã làm tròn kg. */
  qty: MovementQuantities;
}

export interface MovementResolution {
  records: MovementRecord[];
  errors: RowIssue[];
  warnings: RowIssue[];
}

export function resolveMovementRows(rows: MovementRow[], ref: ReferenceData): MovementResolution {
  const records: MovementRecord[] = [];
  const errors: RowIssue[] = [];
  const warnings: RowIssue[] = [];
  const seen = new Map<string, number>();

  for (const r of rows) {
    const at = { sheet: r.sheet, row: r.row };
    let ok = true;
    const factoryId = ref.factoryIdByWarehouse.get(r.orgCode.toUpperCase());
    if (factoryId === undefined) {
      errors.push({ ...at, column: 'Org Code', message: `Mã kho "${r.orgCode}" không có trong danh mục nhà máy` });
      ok = false;
    }
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (materialId === undefined) {
      errors.push({ ...at, column: 'Item code', message: `Mã NL "${r.materialCode}" không có trong danh mục` });
      ok = false;
    }
    if (r.uom.trim().toLowerCase() !== 'kg') {
      errors.push({ ...at, column: 'UOM', message: `Đơn vị "${r.uom}" không phải Kg` });
      ok = false;
    }
    for (const field of Object.keys(MOVEMENT_QTY_COLUMNS) as MovementQtyField[]) {
      if (!MAY_BE_NEGATIVE.includes(field) && r.qty[field] < 0) {
        errors.push({ ...at, column: MOVEMENT_QTY_COLUMNS[field], message: `Số âm (${r.qty[field]}) không được nạp` });
        ok = false;
      }
    }
    if (!ok || factoryId === undefined || materialId === undefined) continue;

    const key = pairKey(factoryId, materialId);
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push({ ...at, column: 'Org Code + Item code', message: `Trùng với dòng ${first}` });
      continue;
    }
    seen.set(key, r.row);

    if (!ref.plantItemPairs.has(key)) {
      warnings.push({ ...at, column: 'Org Code + Item code', message: `Cặp ${r.orgCode}–${r.materialCode} không có trong Plant Items (vẫn nạp)` });
    }
    const qty = Object.fromEntries(
      (Object.keys(r.qty) as MovementQtyField[]).map((f) => [f, roundKg(r.qty[f])]),
    ) as MovementQuantities;
    records.push({ factoryId, materialId, qty });
  }
  return { records, errors, warnings };
}
