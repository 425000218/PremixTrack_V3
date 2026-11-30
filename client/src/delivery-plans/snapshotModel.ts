// Mô hình dữ liệu của một ảnh "Chụp lịch" (US-DEL-02). Hàm thuần: nhận CHUYẾN ĐÃ LƯU (tripsFromSaved) đã lọc theo phạm vi hoặc nhóm (snapshotGroups.ts),
// trả về khối dữ liệu mà bộ vẽ canvas (snapshotCanvas.ts) vẽ: 7 ngày, mỗi ngày các khối NCC (như lịch FE, TASK-050), mỗi khối các chuyến.
// Quyền riêng tư (AC-DEL-02.3) được bảo đảm Ở ĐÂY: mỗi chuyến chỉ có 5 trường (nhà máy, mã NL, tên NL, tấn, PO), dựng tường minh nên không thể lọt tồn kho,
// mức cảnh báo, đã nhận/còn thiếu, ghi chú dòng hay trạng thái chuyến (trạng thái Đủ/Một phần/Trễ suy ra từ số đã nhận nên KHÔNG vẽ, khác FE).
// Ảnh chỉ có NCC thuộc nhóm đang chụp: ảnh cho NCC X (phạm vi hoặc nhóm "Theo NCC" = X) không có NCC khác.
import type { Trip } from './planTrips';

export interface SnapshotItem {
  factoryCode: string;
  materialCode: string;
  materialName: string;
  tons: number;
  poNumber: string | null;
}

export interface SnapshotSupplierBlock {
  supplierCode: string;
  supplierName: string;
  /** Tên viết tắt (Q-130) cho tiêu đề khối hẹp; null = dùng tên đầy đủ. */
  shortName: string | null;
  tons: number;
  items: SnapshotItem[];
}

export interface SnapshotDay {
  iso: string;
  /** 0 = Thứ 2 … 6 = CN. */
  weekday: number;
  isToday: boolean;
  tons: number;
  /** Số chuyến trong ngày. */
  trips: number;
  suppliers: SnapshotSupplierBlock[];
}

export interface SnapshotModel {
  /** Nhà máy có trong ảnh (chú giải), xếp theo mã. */
  factories: string[];
  /** NCC có trong ảnh (chú giải), xếp theo mã. */
  suppliers: { code: string; name: string }[];
  days: SnapshotDay[];
  totalTons: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** NCC có chuyến đã lưu (trong nhà máy đã chọn, '' = mọi nhà máy), xếp theo mã: danh sách chọn "Nhà cung cấp" (AC-DEL-02.7). */
export function snapshotSuppliers(saved: Trip[], factory: string): { code: string; name: string; shortName: string | null }[] {
  const map = new Map<string, { name: string; shortName: string | null }>();
  for (const t of saved) if (!factory || t.factoryCode === factory) map.set(t.supplierCode, { name: t.supplierName, shortName: t.supplierShortName });
  return [...map.entries()].map(([code, v]) => ({ code, ...v })).sort((a, b) => a.code.localeCompare(b.code));
}

/** Nhà máy có chuyến đã lưu, xếp theo mã. */
export const snapshotFactories = (saved: Trip[]): string[] => [...new Set(saved.map((t) => t.factoryCode))].sort((a, b) => a.localeCompare(b));

/** Số dòng kế hoạch (dòng lưới) có trong tập chuyến: ghi vào nhật ký "Đã gửi". */
export const snapshotRows = (trips: Trip[]): number => new Set(trips.map((t) => t.lineKey)).size;

/** Dựng mô hình ảnh cho một tập chuyến (đã lọc); null khi không có chuyến (không có ảnh để chụp). */
export function buildSnapshotModel(trips: Trip[], days: string[], todayIso: string): SnapshotModel | null {
  if (trips.length === 0) return null;
  const outDays: SnapshotDay[] = days.map((iso, weekday) => {
    const blocks = new Map<string, SnapshotSupplierBlock>();
    for (const t of trips) {
      if (t.day !== weekday) continue;
      const b = blocks.get(t.supplierCode) ?? { supplierCode: t.supplierCode, supplierName: t.supplierName, shortName: t.supplierShortName, tons: 0, items: [] };
      b.items.push({ factoryCode: t.factoryCode, materialCode: t.materialCode, materialName: t.materialName, tons: t.tons, poNumber: t.poNumber });
      blocks.set(t.supplierCode, b);
    }
    const suppliers = [...blocks.values()]
      .sort((a, b) => a.supplierCode.localeCompare(b.supplierCode))
      .map((b) => ({
        ...b,
        tons: round3(b.items.reduce((a, i) => a + i.tons, 0)),
        items: b.items.sort((a, c) => a.factoryCode.localeCompare(c.factoryCode) || a.materialCode.localeCompare(c.materialCode) || (a.poNumber ?? '').localeCompare(c.poNumber ?? '')),
      }));
    return {
      iso,
      weekday,
      isToday: iso === todayIso,
      tons: round3(suppliers.reduce((a, b) => a + b.tons, 0)),
      trips: suppliers.reduce((a, b) => a + b.items.length, 0),
      suppliers,
    };
  });
  const supplierNames = new Map<string, string>();
  for (const t of trips) supplierNames.set(t.supplierCode, t.supplierName);
  return {
    factories: snapshotFactories(trips),
    suppliers: [...supplierNames.entries()].map(([code, name]) => ({ code, name })).sort((a, b) => a.code.localeCompare(b.code)),
    days: outDays,
    totalTons: round3(outDays.reduce((a, d) => a + d.tons, 0)),
  };
}

/** Ảnh có vẽ thanh khối NCC trong ngày và dòng số chuyến hay không. */
export interface SnapshotLayout {
  supplierBlocks: boolean;
  tripCount: boolean;
}

/**
 * Bố cục ảnh (AC-DEL-02.12, chủ dự án 30/11/2026): ảnh chỉ MỘT NCC (xuất theo NCC, hoặc lọc đúng một NCC) đã ghi NCC ở dòng phạm vi và chú giải đầu ảnh,
 * nên bỏ thanh khối NCC trong từng ngày và dòng số chuyến (giữ tổng tấn ngày). Ảnh nhiều NCC giữ cả hai như trước.
 */
export function snapshotLayout(model: Pick<SnapshotModel, 'suppliers'>): SnapshotLayout {
  const many = model.suppliers.length > 1;
  return { supplierBlocks: many, tripCount: many };
}

/**
 * Tiêu đề một ngày vẽ gì dưới thứ/ngày (AC-DEL-02.13, chủ dự án 30/11/2026): ngày không có chuyến để trống hẳn, không "0 t" và không "0 chuyến" ở mọi kiểu ảnh;
 * ngày có chuyến luôn có tổng tấn, có số chuyến khi ảnh nhiều NCC (`snapshotLayout`).
 */
export function snapshotDaySummary(layout: SnapshotLayout, day: Pick<SnapshotDay, 'trips'>): { tripCount: boolean; tons: boolean } {
  const has = day.trips > 0;
  return { tripCount: has && layout.tripCount, tons: has };
}

/** Ghi chú người chụp: bỏ khoảng trắng hai đầu, tối đa 200 ký tự (AC-DEL-02.3). */
export const NOTE_MAX = 200;
export const cleanNote = (s: string) => s.trim().slice(0, NOTE_MAX);
