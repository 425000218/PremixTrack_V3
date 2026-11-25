// Thẻ "Lịch NCC giao" của Bảng điều khiển (AC-VIE-01.7 → .9): gom chuyến của MỘT ngày theo nhà cung cấp. Hàm thuần, không gọi API,
// không đọc đồng hồ ("hôm nay" truyền vào). Chuyến và trạng thái dùng lại `tripsFromSaved` / `tripStatus` (cùng nguồn với ảnh chụp lịch);
// số tấn là số server trả, ở đây chỉ cộng tổng hiển thị (G3). Ý theo `deliveriesOfDay` của bản FE.
import type { PlanWeek } from '../delivery-plans/deliveryPlanApi';
import { sumTons, tripsFromSaved, type Trip } from '../delivery-plans/planTrips';

export interface ScheduleTrip extends Trip {
  /** Để dựng liên kết sang Kế hoạch giao (Trip chỉ có mã nhà máy). */
  factoryId: number;
}

export interface SupplierGroup {
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  tons: number;
  trips: ScheduleTrip[];
}

export interface DaySchedule {
  groups: SupplierGroup[];
  trips: number;
  tons: number;
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** Chuyến đã lưu của ngày `dayIso` trong tuần `week`; ngày không thuộc tuần thì rỗng. */
export function tripsOfDay(week: PlanWeek, dayIso: string, todayIso: string): ScheduleTrip[] {
  const day = week.days.indexOf(dayIso);
  if (day < 0) return [];
  return tripsFromSaved(week.lines, week.days, todayIso)
    .filter((t) => t.day === day)
    .map((t) => ({ ...t, factoryId: week.lines[Number(t.lineKey.slice(1))].factoryId }));
}

/** Gom theo NCC (mã NCC tăng dần); trong NCC: mã NL, nhà máy, số PO (không PO trước). */
export function groupBySupplier(trips: ScheduleTrip[]): SupplierGroup[] {
  const map = new Map<string, SupplierGroup>();
  for (const t of trips) {
    const g = map.get(t.supplierCode) ?? { supplierCode: t.supplierCode, supplierName: t.supplierName, supplierShortName: t.supplierShortName, tons: 0, trips: [] };
    g.trips.push(t);
    map.set(t.supplierCode, g);
  }
  return [...map.values()]
    .map((g) => ({ ...g, tons: sumTons(g.trips), trips: [...g.trips].sort((a, b) => cmp(a.materialCode, b.materialCode) || cmp(a.factoryCode, b.factoryCode) || cmp(a.poNumber ?? '', b.poNumber ?? '')) }))
    .sort((a, b) => cmp(a.supplierCode, b.supplierCode));
}

export function scheduleOfDay(week: PlanWeek, dayIso: string, todayIso: string): DaySchedule {
  const trips = tripsOfDay(week, dayIso, todayIso);
  return { groups: groupBySupplier(trips), trips: trips.length, tons: sumTons(trips) };
}
