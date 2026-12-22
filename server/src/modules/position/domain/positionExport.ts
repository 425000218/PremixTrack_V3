// Dựng nội dung bảng xuất Excel của vị thế (US-POS-03): chọn cột, tiêu đề theo ngôn ngữ, kiểu ô (chữ / số / ngày). Hàm thuần.
// KHÔNG tính lại đại lượng nào (G3): mọi số lấy nguyên từ dòng vị thế đã tính ở calculatePosition; ở đây chỉ chọn và gắn nhãn.
// Ô chữ luôn là kind 'text' để lớp ghi file ghi dạng chữ: chuỗi bắt đầu `=`, `+`, `-`, `@` không bao giờ thành công thức (AC-POS-03.4).
import type { AlertLevel, DataWarning } from './calculatePosition.js';

export const EXPORT_LANGS = ['vi', 'en'] as const;
export type ExportLang = (typeof EXPORT_LANGS)[number];

type Source = 'text' | 'number' | 'date' | 'level' | 'flags';

interface ColumnDef {
  source: Source;
  vi: string;
  en: string;
}

/** Cột xuất, theo thứ tự mặc định. Khóa trùng tên trường của dòng vị thế. */
const COLUMNS = {
  factoryCode: { source: 'text', vi: 'Nhà máy', en: 'Factory' },
  materialCode: { source: 'text', vi: 'Mã NL', en: 'Material code' },
  materialName: { source: 'text', vi: 'Tên nguyên liệu', en: 'Material name' },
  category: { source: 'text', vi: 'Category', en: 'Category' },
  materialGroup: { source: 'text', vi: 'Nhóm', en: 'Group' },
  level: { source: 'level', vi: 'Mức', en: 'Level' },
  doi: { source: 'number', vi: 'DOI (ngày)', en: 'DOI (days)' },
  stockoutDate: { source: 'date', vi: 'Ngày hết hàng', en: 'Stockout date' },
  coverDoi: { source: 'number', vi: 'Ngày được bảo vệ', en: 'Days covered' },
  coverStockoutDate: { source: 'date', vi: 'Hết hàng (tính cả PO)', en: 'Stockout incl. PO' },
  needByDate: { source: 'date', vi: 'Cần hàng về trước', en: 'Needed by' },
  orderByDate: { source: 'date', vi: 'Đặt muộn nhất', en: 'Order by' },
  sohKg: { source: 'number', vi: 'SOH (kg)', en: 'SOH (kg)' },
  blockedKg: { source: 'number', vi: 'Khóa (kg)', en: 'Blocked (kg)' },
  availableKg: { source: 'number', vi: 'Khả dụng (kg)', en: 'Available (kg)' },
  dailyKg: { source: 'number', vi: 'Tiêu hao/ngày (kg)', en: 'Usage/day (kg)' },
  inTransitKg: { source: 'number', vi: 'Đi đường (kg)', en: 'In transit (kg)' },
  poPendingKg: { source: 'number', vi: 'PO chưa giao (kg)', en: 'Undelivered PO (kg)' },
  usageProgressPct: { source: 'number', vi: 'Ngưỡng %', en: 'Usage %' },
  delivery7dKg: { source: 'number', vi: 'Lịch giao 7N (kg)', en: '7-day deliveries (kg)' },
  prevMonthUsageKg: { source: 'number', vi: 'Tiêu hao tháng trước (kg)', en: 'Last month usage (kg)' },
  mtdUsageKg: { source: 'number', vi: 'Tiêu hao MTD (kg)', en: 'MTD usage (kg)' },
  forecastMonthKg: { source: 'number', vi: 'Dự báo tháng (kg)', en: 'Monthly forecast (kg)' },
  demandMonthKg: { source: 'number', vi: 'Nhu cầu tháng đang dùng (kg)', en: 'Monthly demand used (kg)' },
  dataWarnings: { source: 'flags', vi: 'Cờ dữ liệu', en: 'Data flags' },
} as const satisfies Record<string, ColumnDef>;

export type ExportColumnKey = keyof typeof COLUMNS;
export const EXPORT_COLUMN_KEYS = Object.keys(COLUMNS) as ExportColumnKey[];
/** Không chọn cột nào thì xuất các cột bảng hiện mặc định (khớp màn hình khi chưa đổi bộ chọn cột). */
export const DEFAULT_EXPORT_COLUMNS: readonly ExportColumnKey[] = [
  'factoryCode',
  'materialCode',
  'materialName',
  'level',
  'doi',
  'stockoutDate',
  'coverDoi',
  'coverStockoutDate',
  'needByDate',
  'orderByDate',
  'sohKg',
  'blockedKg',
  'availableKg',
  'dailyKg',
  'inTransitKg',
  'poPendingKg',
  'dataWarnings',
];

const LEVEL_LABEL: Record<ExportLang, Record<AlertLevel, string>> = {
  vi: { CRITICAL: 'Nguy cấp', WARNING: 'Cảnh báo', OVERSTOCK: 'Tồn dư', BALANCED: 'Cân đối', NO_DEMAND: 'Không nhu cầu' },
  en: { CRITICAL: 'Critical', WARNING: 'Warning', OVERSTOCK: 'Overstock', BALANCED: 'Balanced', NO_DEMAND: 'No demand' },
};

const FLAG_LABEL: Record<ExportLang, Record<DataWarning, string>> = {
  vi: {
    MISSING_SOH: 'Thiếu SOH',
    MISSING_FORECAST: 'Thiếu dự báo',
    MISSING_MOVEMENT: 'Thiếu Movement',
    FEW_ACTIVE_DAYS: 'Ít ngày chạy máy',
    BLOCKED_EXCEEDS_SOH: 'Khóa lớn hơn tồn',
    MISSING_PO_PENDING: 'Chưa nạp PO Pending',
    PO_LATE_RECEIPT: 'PO trễ hạn nhận',
    PREV_MONTH_USAGE: 'Dùng nhịp tháng trước',
    DEMAND_OVERRIDE: 'Nhu cầu sửa tay',
    FORECAST_NEWER_THAN_OVERRIDE: 'Forecast mới hơn số sửa tay',
    UNUSED_STOCK: 'Tồn không sử dụng',
    REORDER_NEEDED: 'Cần đặt hàng',
    USAGE_DEVIATION: 'Tiêu hao lệch dự báo',
  },
  en: {
    MISSING_SOH: 'Missing SOH',
    MISSING_FORECAST: 'Missing forecast',
    MISSING_MOVEMENT: 'Missing Movement',
    FEW_ACTIVE_DAYS: 'Few production days',
    BLOCKED_EXCEEDS_SOH: 'Blocked exceeds stock',
    MISSING_PO_PENDING: 'PO Pending not loaded',
    PO_LATE_RECEIPT: 'Late PO receipt',
    PREV_MONTH_USAGE: 'Using last month rate',
    DEMAND_OVERRIDE: 'Manual demand',
    FORECAST_NEWER_THAN_OVERRIDE: 'Forecast newer than manual figure',
    UNUSED_STOCK: 'Unused stock',
    REORDER_NEEDED: 'Reorder needed',
    USAGE_DEVIATION: 'Usage deviates from forecast',
  },
};

const INFO_LABEL = {
  vi: { snapshot: 'Ngày chốt', exportedAt: 'Xuất lúc', sheet: 'Vi the' },
  en: { snapshot: 'Snapshot date', exportedAt: 'Exported at', sheet: 'Position' },
} as const;

/** Phần của dòng vị thế mà bản xuất cần (khai báo theo cấu trúc để domain không import lớp service). */
export interface ExportableRow {
  factoryCode: string;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  level: AlertLevel;
  doi: number | null;
  stockoutDate: string | null;
  coverDoi: number | null;
  coverStockoutDate: string | null;
  needByDate: string | null;
  orderByDate: string | null;
  sohKg: number;
  blockedKg: number;
  availableKg: number;
  dailyKg: number;
  inTransitKg: number;
  poPendingKg: number;
  usageProgressPct: number | null;
  delivery7dKg: number;
  prevMonthUsageKg: number | null;
  mtdUsageKg: number | null;
  forecastMonthKg: number | null;
  demandMonthKg: number | null;
  dataWarnings: DataWarning[];
  poLateAge: { months: number; days: number } | null;
  usageDeviation: { direction: 'UP' | 'DOWN'; percent: number } | null;
}

/** Ô của bảng xuất. `empty` = không có giá trị (ghi ô trống, không ghi số 0 hay dấu gạch). */
export type ExportCell = { kind: 'text'; value: string } | { kind: 'number'; value: number } | { kind: 'date'; value: string } | { kind: 'empty' };

export interface PositionSheet {
  sheetName: string;
  /** Hàng đầu: ngày chốt (ô ngày) và thời điểm xuất (chữ `dd/MM/yyyy HH:mm`). */
  info: ExportCell[];
  header: string[];
  body: ExportCell[][];
}

const EMPTY: ExportCell = { kind: 'empty' };

function flagText(lang: ExportLang, row: ExportableRow, flag: DataWarning): string {
  const label = FLAG_LABEL[lang][flag];
  if (flag === 'PO_LATE_RECEIPT' && row.poLateAge) {
    const { months, days } = row.poLateAge;
    return `${label} (${lang === 'vi' ? `${months} tháng ${days} ngày` : `${months} mo ${days} d`})`;
  }
  if (flag === 'USAGE_DEVIATION' && row.usageDeviation) {
    const pct = lang === 'vi' ? String(row.usageDeviation.percent).replace('.', ',') : String(row.usageDeviation.percent);
    const up = row.usageDeviation.direction === 'UP';
    const dir = lang === 'vi' ? (up ? 'tăng' : 'giảm') : up ? 'up' : 'down';
    return `${label}: ${dir} ${pct}%`;
  }
  return label;
}

function cellOf(lang: ExportLang, key: ExportColumnKey, row: ExportableRow): ExportCell {
  const source = COLUMNS[key].source;
  if (source === 'level') return { kind: 'text', value: LEVEL_LABEL[lang][row.level] };
  if (source === 'flags') return row.dataWarnings.length === 0 ? EMPTY : { kind: 'text', value: row.dataWarnings.map((f) => flagText(lang, row, f)).join('; ') };
  const value = (row as unknown as Record<string, string | number | null | undefined>)[key];
  if (value === null || value === undefined) return EMPTY;
  return { kind: source, value } as ExportCell;
}

export interface BuildPositionSheetInput {
  rows: readonly ExportableRow[];
  /** Khóa cột theo thứ tự hiển thị (đã kiểm ở DTO). Rỗng thì dùng cột mặc định. */
  columns: readonly ExportColumnKey[];
  lang: ExportLang;
  /** YYYY-MM-DD */
  snapshotDate: string;
  /** `dd/MM/yyyy HH:mm` theo APP_TIMEZONE, service dựng từ AppClock. */
  exportedAtText: string;
}

export function buildPositionSheet(input: BuildPositionSheetInput): PositionSheet {
  const { lang } = input;
  const keys = input.columns.length > 0 ? input.columns : DEFAULT_EXPORT_COLUMNS;
  return {
    sheetName: INFO_LABEL[lang].sheet,
    info: [
      { kind: 'text', value: INFO_LABEL[lang].snapshot },
      { kind: 'date', value: input.snapshotDate },
      { kind: 'text', value: INFO_LABEL[lang].exportedAt },
      { kind: 'text', value: input.exportedAtText },
    ],
    header: keys.map((k) => COLUMNS[k][lang]),
    body: input.rows.map((r) => keys.map((k) => cellOf(lang, k, r))),
  };
}

/** Tên file `vi-the-<yyyyMMdd của ngày chốt>.xlsx`. */
export const exportFileName = (snapshotDate: string): string => `vi-the-${snapshotDate.replaceAll('-', '')}.xlsx`;
