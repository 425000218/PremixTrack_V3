// Quy tắc dòng On Hand (BR-02, BR-15c, BR-21, BR-21a, BR-22a, Q-005, Q-023). Hàm thuần.
import { roundKg } from './quantity.js';
import { pairKey, type ReferenceData } from './referenceData.js';
import type { RowIssue } from './rowIssue.js';

/** Một dòng RAW đã đọc từ sheet SOH (parser đã bỏ dòng tổng, dòng TRANSIT). */
export interface OnHandRow {
  sheet: string;
  row: number;
  orgCode: string;
  materialCode: string;
  /** Số SOH gốc trong file (có thể có số lẻ). */
  soh: number;
}

/** Một dòng TRANSIT của sheet SOH: hàng TO đã xuất từ kho, kho nhận chưa nhận. Không lưu (BR-15c), chỉ dùng kiểm chéo (BR-15d). */
export interface TransitRow {
  sheet: string;
  row: number;
  /** Mã kho xuất, đã bỏ hậu tố "-Transit" của ORG CODE. */
  warehouse: string;
  materialCode: string;
  qty: number;
}

export interface TransitRecord {
  factoryId: number;
  materialId: number;
  qtyKg: number;
}

export interface SohRecord {
  factoryId: number;
  materialId: number;
  sohKg: number;
}

export interface OnHandResolution {
  records: SohRecord[];
  errors: RowIssue[];
  warnings: RowIssue[];
}

export const PAIR_NOT_IN_MASTER = 'PAIR_NOT_IN_MASTER';

export function resolveOnHandRows(rows: OnHandRow[], ref: ReferenceData): OnHandResolution {
  const records: SohRecord[] = [];
  const errors: RowIssue[] = [];
  const warnings: RowIssue[] = [];
  const seen = new Map<string, number>();

  for (const r of rows) {
    const at = { sheet: r.sheet, row: r.row };
    let ok = true;
    const factoryId = ref.factoryIdByWarehouse.get(r.orgCode.toUpperCase());
    if (factoryId === undefined) {
      errors.push({ ...at, column: 'ORG CODE', message: `Mã kho "${r.orgCode}" không có trong danh mục nhà máy` });
      ok = false;
    }
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (materialId === undefined) {
      errors.push({ ...at, column: 'ITEM CODE', message: `Mã NL "${r.materialCode}" không có trong danh mục` });
      ok = false;
    }
    if (r.soh < 0) {
      errors.push({ ...at, column: 'SOH', message: `SOH âm (${r.soh}) không được nạp` });
      ok = false;
    }
    if (!ok || factoryId === undefined || materialId === undefined) continue;

    const key = pairKey(factoryId, materialId);
    const first = seen.get(key);
    if (first !== undefined) {
      errors.push({ ...at, column: 'ORG CODE + ITEM CODE', message: `Trùng với dòng ${first}` });
      continue;
    }
    seen.set(key, r.row);

    if (!ref.plantItemPairs.has(key)) {
      warnings.push({
        ...at,
        column: 'ORG CODE + ITEM CODE',
        message: `Cặp ${r.orgCode}–${r.materialCode} không có trong Plant Items (vẫn nạp)`,
      });
    }
    records.push({ factoryId, materialId, sohKg: roundKg(r.soh) });
  }
  return { records, errors, warnings };
}

/** Đổi dòng TRANSIT sang (nhà máy, NL); mã lạ bỏ qua vì dòng TRANSIT không được lưu (dòng RAW đã kiểm mã). */
export function resolveTransitRows(rows: TransitRow[], ref: ReferenceData): TransitRecord[] {
  const out: TransitRecord[] = [];
  for (const r of rows) {
    const factoryId = ref.factoryIdByWarehouse.get(r.warehouse.toUpperCase());
    const materialId = ref.materialIdByCode.get(r.materialCode.toUpperCase());
    if (factoryId !== undefined && materialId !== undefined) out.push({ factoryId, materialId, qtyKg: roundKg(r.qty) });
  }
  return out;
}
