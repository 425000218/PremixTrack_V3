// Gọi API báo cáo R4 "Biến động dự báo" (M15 bước B6, làm lại 25/11/2026, Q-131): GET /reports/forecast-changes. Chỉ đọc. Kiểu khớp
// server/src/modules/reports/dto/forecast-changes.dto.ts; giao diện chỉ hiển thị, không tính chênh, %, tổng hay chọn bản đang so (AC-RPT-00.10).
import { apiGet, type ApiSuccess } from '../api/client';

/** Một lần nạp Forecast: ngày lập (YYYY-MM-DD) và tháng dự báo sớm nhất của lần nạp (YYYY-MM). */
export interface ForecastVersion {
  versionDate: string;
  periodMonth: string;
}

export type ForecastDirection = 'UP' | 'DOWN' | 'FLAT';

/** So sánh bản mới với bản trước (do server tính, BR-79). */
export interface ForecastComparison {
  newKg: number | null;
  oldKg: number | null;
  /** mới − trước; null khi cả hai bản đều không có dòng. */
  diffKg: number | null;
  /** Làm tròn 1 chữ số; null khi bản trước bằng 0 hoặc không có dòng ("Mới" hoặc không có gì để so). */
  pct: number | null;
  /** Bản trước bằng 0 hoặc không có dòng mà bản mới > 0: chip "Mới", không có %. */
  isNew: boolean;
  direction: ForecastDirection | null;
}

export interface ForecastCompareRow {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  materialGroup: string;
  category: string;
  /** Số theo từng lần nạp, CÙNG thứ tự `selected` (mới nhất trước); null = lần nạp không có dòng này (không nội suy). */
  cells: (number | null)[];
  compare: ForecastComparison;
}

export interface ForecastCompareTotal {
  /** Số dòng sau lọc (toàn bộ, không theo trang). */
  rowCount: number;
  cells: (number | null)[];
  compare: ForecastComparison;
}

export interface ForecastChangesData {
  /** Mọi lần nạp trong phạm vi, mới nhất trước. */
  versions: ForecastVersion[];
  /** Các lần nạp đang hiển thị, mới nhất trước (thứ tự cột và của `cells`). */
  selected: string[];
  /** Cặp đang so; null khi chưa đủ hai lần nạp. */
  compare: { newVersion: string; oldVersion: string } | null;
  total: ForecastCompareTotal;
  rows: ForecastCompareRow[];
}

export function getForecastChanges(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<ForecastChangesData>> {
  return apiGet<ForecastChangesData>(`/reports/forecast-changes?${queryString}`, signal);
}
