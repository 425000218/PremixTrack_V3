// Mô hình dữ liệu của ảnh "Chụp lịch" gửi một nhà cung cấp (US-DEL-02). Hàm thuần: nhận CHUYẾN ĐÃ LƯU (tripsFromSaved), lọc đúng một NCC (và tùy chọn
// một nhà máy), trả về khối dữ liệu mà bộ vẽ canvas (snapshotCanvas.ts) vẽ. Quyền riêng tư (AC-DEL-02.3) được bảo đảm Ở ĐÂY: mỗi mục chỉ có 5 trường
// (nhà máy, mã NL, tên NL, tấn, PO), được dựng tường minh nên không thể lọt tồn kho, mức cảnh báo, đã nhận/còn thiếu, ghi chú dòng hay NCC khác.
import type { Trip } from './planTrips';

export interface SnapshotItem {
  factoryCode: string;
  materialCode: string;
  materialName: string;
  tons: number;
  poNumber: string | null;
}

export interface SnapshotDay {
  iso: string;
  /** 0 = Thứ 2 … 6 = CN. */
  weekday: number;
  tons: number;
  items: SnapshotItem[];
}

export interface SnapshotModel {
  supplierCode: string;
  supplierName: string;
  /** '' = mọi nhà máy của NCC. */
  factoryCode: string;
  days: SnapshotDay[];
  totalTons: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** NCC có chuyến đã lưu (trong nhà máy đã chọn, '' = mọi nhà máy), xếp theo mã: danh sách chọn của hộp thoại, và danh sách ảnh của "Tải tất cả NCC" (AC-DEL-02.7). */
export function snapshotSuppliers(saved: Trip[], factory: string): { code: string; name: string; shortName: string | null }[] {
  const map = new Map<string, { name: string; shortName: string | null }>();
  for (const t of saved) if (!factory || t.factoryCode === factory) map.set(t.supplierCode, { name: t.supplierName, shortName: t.supplierShortName });
  return [...map.entries()].map(([code, v]) => ({ code, ...v })).sort((a, b) => a.code.localeCompare(b.code));
}

/** Nhà máy có chuyến đã lưu, xếp theo mã. */
export const snapshotFactories = (saved: Trip[]): string[] => [...new Set(saved.map((t) => t.factoryCode))].sort((a, b) => a.localeCompare(b));

/** Dựng mô hình ảnh cho một NCC; null khi NCC không có chuyến đã lưu trong phạm vi (không có ảnh để chụp). */
export function buildSnapshotModel(saved: Trip[], days: string[], supplierCode: string, factory: string): SnapshotModel | null {
  const mine = saved.filter((t) => t.supplierCode === supplierCode && (!factory || t.factoryCode === factory));
  if (mine.length === 0) return null;
  const outDays: SnapshotDay[] = days.map((iso, weekday) => {
    const items: SnapshotItem[] = mine
      .filter((t) => t.day === weekday)
      .sort((a, b) => a.factoryCode.localeCompare(b.factoryCode) || a.materialCode.localeCompare(b.materialCode) || (a.poNumber ?? '').localeCompare(b.poNumber ?? ''))
      .map((t) => ({ factoryCode: t.factoryCode, materialCode: t.materialCode, materialName: t.materialName, tons: t.tons, poNumber: t.poNumber }));
    return { iso, weekday, tons: round3(items.reduce((a, i) => a + i.tons, 0)), items };
  });
  return { supplierCode, supplierName: mine[0].supplierName, factoryCode: factory, days: outDays, totalTons: round3(outDays.reduce((a, d) => a + d.tons, 0)) };
}

/** Tên file ảnh: `lich-giao-<mã NCC>-<yyyyMMdd của Thứ 2>.png` (AC-DEL-02.4); ký tự lạ trong mã NCC thành `_`. */
export const snapshotFileName = (supplierCode: string, weekStart: string) => `lich-giao-${supplierCode.replace(/[^A-Za-z0-9._-]/g, '_')}-${weekStart.split('-').join('')}.png`;

/** Tên file ZIP của "Tải tất cả NCC". */
export const snapshotZipName = (weekStart: string) => `lich-giao-${weekStart.split('-').join('')}.zip`;

/** Ghi chú người chụp: bỏ khoảng trắng hai đầu, tối đa 200 ký tự (AC-DEL-02.3). */
export const NOTE_MAX = 200;
export const cleanNote = (s: string) => s.trim().slice(0, NOTE_MAX);
