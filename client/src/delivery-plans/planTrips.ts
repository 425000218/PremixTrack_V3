// Chuyến giao = một ô ngày có số tấn > 0 của một dòng lưới (F07, US-DEL-01, US-DEL-02). Hàm thuần: đổi DraftLine (lưới đang sửa) hoặc PlanLine
// (dòng đã lưu, server trả) thành danh sách chuyến để xuất Excel và chụp lịch. Không gọi API, không đọc đồng hồ ("hôm nay" truyền vào).
// Không tính nghiệp vụ (G3): số kế hoạch là số người dùng gõ hoặc server lưu, số đã nhận là số server trả (BR-26b); đây chỉ là cách nhìn.
// Chép ý từ `tripsOf`, `savedTrips`, `tripStatus` của bản FE (TASK-050); bản 3 không có kiểu Trip nên dựng lại từ hai kiểu dòng của bản 3.
import type { PlanLine } from './deliveryPlanApi';
import type { DraftLine } from './planDraft';
import { cellChanged, parseCell, type Baseline } from './planView';

export type TripStatus = 'draft' | 'done' | 'partial' | 'late' | 'planned';

export interface Trip {
  /** Khóa dòng lưới (ổn định giữa các ô của cùng một dòng). */
  lineKey: string;
  /** 0 = Thứ 2 … 6 = CN. */
  day: number;
  tons: number;
  factoryCode: string;
  materialCode: string;
  materialName: string;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
  poNumber: string | null;
  note: string;
  /** Tấn đã nhận ngày đó (server trả, BR-26b); nháp chưa lưu = 0. */
  received: number;
  status: TripStatus;
  /** Ô chưa lưu: dòng nháp "Đề xuất", dòng mới, hoặc ô đã sửa so với lúc tải. */
  unsaved: boolean;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** Chỉ số ngày hợp lệ và số tấn > 0 mới là chuyến; ô trống, sai, ≤ 0 → null. */
const positive = (v: number | null): number | null => (v !== null && Number.isFinite(v) && v > 0 ? v : null);

/**
 * Trạng thái một chuyến đã lưu: ngày đã qua (< hôm nay) so đã nhận với kế hoạch (≥ → đủ, > 0 → một phần, 0 → trễ);
 * hôm nay và tương lai → dự kiến. Chuyến chưa lưu luôn là "nháp".
 */
export function tripStatus(dayIso: string, todayIso: string, plannedTons: number, receivedTons: number, unsaved: boolean): TripStatus {
  if (unsaved) return 'draft';
  if (dayIso >= todayIso) return 'planned';
  if (receivedTons >= plannedTons) return 'done';
  return receivedTons > 0 ? 'partial' : 'late';
}

/** Chuyến của lưới ĐANG THẤY (kể cả nháp "Đề xuất" và ô sửa chưa lưu). `rows` là các dòng đang hiện sau lọc; `baseline` là giá trị lúc tải. */
export function tripsFromDraft(rows: DraftLine[], days: string[], todayIso: string, baseline: Baseline): Trip[] {
  const out: Trip[] = [];
  for (const l of rows) {
    l.cells.forEach((cell, day) => {
      const tons = positive(parseCell(cell));
      if (tons === null) return;
      const unsaved = Boolean(l.draft) || l.short === null || cellChanged(baseline, l.key, day, cell);
      const received = unsaved ? 0 : (l.received[day] ?? 0);
      out.push({
        lineKey: l.key,
        day,
        tons,
        factoryCode: l.factoryCode,
        materialCode: l.materialCode,
        materialName: l.materialName,
        supplierCode: l.supplierCode,
        supplierName: l.supplierName,
        supplierShortName: l.supplierShortName,
        poNumber: l.poNumber,
        note: l.note ?? '',
        received,
        status: tripStatus(days[day] ?? '', todayIso, tons, received, unsaved),
        unsaved,
      });
    });
  }
  return out;
}

/** Chuyến ĐÃ LƯU lấy thẳng từ dữ liệu server (không qua lưới đang sửa), dùng cho Chụp lịch (AC-DEL-02.2). */
export function tripsFromSaved(lines: PlanLine[], days: string[], todayIso: string): Trip[] {
  const out: Trip[] = [];
  lines.forEach((l, i) => {
    l.planned.forEach((v, day) => {
      const tons = positive(v);
      if (tons === null) return;
      const received = l.received[day] ?? 0;
      out.push({
        lineKey: `s${i}`,
        day,
        tons,
        factoryCode: l.factoryCode,
        materialCode: l.materialCode,
        materialName: l.materialName,
        supplierCode: l.supplierCode,
        supplierName: l.supplierName,
        supplierShortName: l.supplierShortName,
        poNumber: l.poNumber,
        note: l.note ?? '',
        received,
        status: tripStatus(days[day] ?? '', todayIso, tons, received, false),
        unsaved: false,
      });
    });
  });
  return out;
}

export const sumTons = (trips: Trip[]) => round3(trips.reduce((a, t) => a + t.tons, 0));
