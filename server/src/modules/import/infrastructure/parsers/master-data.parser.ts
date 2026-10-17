// Parser Master Data.xlsx (PLAN-001 mục 2): hàm thuần trên các dòng của 4 sheet
// Plants, Items, Plant Items, Vendors. Sheet Vendor Items bỏ qua (DM-17 chưa làm, có cột giá — BR-01).
// Chỉ đổi kiểu và báo ô thiếu; quy tắc nghiệp vụ ở domain/masterData.ts.
import type {
  MasterData,
  MasterItem,
  MasterPlant,
  MasterPlantItem,
  MasterVendor,
} from '../../domain/masterData.js';
import type { RowIssue } from '../../domain/rowIssue.js';
import { cellOf, findHeader, isBlankRow, missingColumnsIssue, text, type HeaderMatch, type WorkbookRows } from './sheet-rows.js';

export const MASTER_SHEETS = {
  plants: { name: 'Plants', columns: ['Mã nhà máy', 'Tên nhà máy', 'Region', 'Type', 'Org codes'] },
  items: { name: 'Items', columns: ['Item code', 'Item name', 'Category', 'Nhóm', 'Quy cách', 'Bao (kg)', 'UOM', 'Item type'] },
  plantItems: { name: 'Plant Items', columns: ['Org code', 'Item code'] },
  vendors: { name: 'Vendors', columns: ['Vendor account', 'Vendor name', 'Group', 'Country'] },
} as const;

export interface ParseResult<T> {
  data: T;
  issues: RowIssue[];
  /** Số dòng dữ liệu đã đọc (không tính tiêu đề, dòng trống). */
  totalRows: number;
}

/** Tìm sheet theo tên, không phân biệt hoa thường, bỏ khoảng trắng hai đầu. */
function sheetByName(workbook: WorkbookRows, name: string) {
  const key = Object.keys(workbook).find((k) => k.trim().toLowerCase() === name.toLowerCase());
  return key === undefined ? undefined : workbook[key];
}

function parseSheet<T>(
  workbook: WorkbookRows,
  spec: { name: string; columns: readonly string[] },
  issues: RowIssue[],
  mapRow: (row: unknown[], header: HeaderMatch, rowNumber: number, need: (column: string) => string | null) => T | null,
): T[] {
  const rows = sheetByName(workbook, spec.name);
  const header = rows ? findHeader(rows, spec.columns) : null;
  if (!rows || !header) {
    issues.push(missingColumnsIssue(spec.name, rows, spec.columns));
    return [];
  }
  const out: T[] = [];
  for (let i = header.headerIndex + 1; i < rows.length; i++) {
    const row = rows[i];
    if (isBlankRow(row)) continue;
    const rowNumber = i + 1;
    let ok = true;
    const need = (column: string) => {
      const value = text(cellOf(row, header, column));
      if (value === null) {
        issues.push({ sheet: spec.name, row: rowNumber, column, message: 'Ô bắt buộc đang trống' });
        ok = false;
      }
      return value;
    };
    const mapped = mapRow(row, header, rowNumber, need);
    if (ok && mapped) out.push(mapped);
  }
  return out;
}

function parseBagKg(value: unknown, rowNumber: number, issues: RowIssue[]): number | null | undefined {
  const raw = text(value);
  if (raw === null) return null; // AC-T2.02: rỗng = hàng xá
  const n = typeof value === 'number' ? value : Number(raw.replace(',', '.'));
  if (!Number.isFinite(n)) {
    issues.push({ sheet: MASTER_SHEETS.items.name, row: rowNumber, column: 'Bao (kg)', message: `"${raw}" không phải số` });
    return undefined;
  }
  return n;
}

export function parseMasterData(workbook: WorkbookRows): ParseResult<MasterData> {
  const issues: RowIssue[] = [];

  const plants = parseSheet<MasterPlant>(workbook, MASTER_SHEETS.plants, issues, (row, h, rowNumber, need) => {
    const factoryCode = need('Mã nhà máy');
    const region = need('Region');
    const warehouseCode = need('Org codes');
    if (!factoryCode || !region || !warehouseCode) return null;
    return {
      sheet: MASTER_SHEETS.plants.name,
      row: rowNumber,
      factoryCode,
      factoryName: text(cellOf(row, h, 'Tên nhà máy')),
      region: region.toUpperCase(),
      plantType: text(cellOf(row, h, 'Type')),
      warehouseCode,
    };
  });

  const items = parseSheet<MasterItem>(workbook, MASTER_SHEETS.items, issues, (row, h, rowNumber, need) => {
    const materialCode = need('Item code');
    const materialName = need('Item name');
    const category = need('Category');
    const materialGroup = need('Nhóm');
    const uom = need('UOM');
    const bagKg = parseBagKg(cellOf(row, h, 'Bao (kg)'), rowNumber, issues);
    if (!materialCode || !materialName || !category || !materialGroup || !uom || bagKg === undefined) return null;
    return {
      sheet: MASTER_SHEETS.items.name,
      row: rowNumber,
      materialCode,
      materialName,
      category,
      materialGroup,
      packingSpec: text(cellOf(row, h, 'Quy cách')),
      bagKg,
      uom,
      itemType: text(cellOf(row, h, 'Item type')),
    };
  });

  const plantItems = parseSheet<MasterPlantItem>(workbook, MASTER_SHEETS.plantItems, issues, (_row, _h, rowNumber, need) => {
    const warehouseCode = need('Org code');
    const materialCode = need('Item code');
    if (!warehouseCode || !materialCode) return null;
    return { sheet: MASTER_SHEETS.plantItems.name, row: rowNumber, warehouseCode, materialCode };
  });

  const vendors = parseSheet<MasterVendor>(workbook, MASTER_SHEETS.vendors, issues, (row, h, rowNumber, need) => {
    const supplierCode = need('Vendor account');
    const supplierName = need('Vendor name');
    const vendorGroup = need('Group');
    if (!supplierCode || !supplierName || !vendorGroup) return null;
    return {
      sheet: MASTER_SHEETS.vendors.name,
      row: rowNumber,
      supplierCode,
      supplierName,
      vendorGroup,
      country: text(cellOf(row, h, 'Country')),
    };
  });

  const totalRows = plants.length + items.length + plantItems.length + vendors.length;
  return { data: { plants, items, plantItems, vendors }, issues, totalRows };
}
