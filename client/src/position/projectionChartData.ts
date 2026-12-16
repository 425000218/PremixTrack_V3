// Chuẩn bị dữ liệu vẽ biểu đồ dự phóng tồn 28 ngày (AC-POS-01.67, .68). Hàm thuần: chỉ chọn và gom giá trị, trạng thái server đã trả
// (`detail.projection`, F04c, BR-34, BR-34a); KHÔNG tính tồn, ngưỡng hay mức nào (G3). Không import React, Recharts hay i18n.
import type { ProjectionCellState, ProjectionDay } from './positionApi';

/** Một điểm của biểu đồ: tồn cuối ngày hai tầng, trạng thái do server gán, sự kiện trong ngày (kg, 0 = không có). */
export interface ProjectionChartRow {
  date: string;
  /** Nhãn ngắn của trục ngang `dd/MM` (cắt từ ngày nghiệp vụ YYYY-MM-DD, không đổi múi giờ). */
  short: string;
  stock1: number;
  stock2: number;
  state1: ProjectionCellState;
  state2: ProjectionCellState;
  /** Kế hoạch giao về trong ngày. */
  plannedKg: number;
  /** TO đi đường về trong ngày. */
  inTransitKg: number;
  /** Lần giao theo đề xuất trong ngày (chỉ tầng 2). */
  suggestedKg: number;
}

export const shortDate = (iso: string): string => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

export function toProjectionChartRows(days: readonly ProjectionDay[]): ProjectionChartRow[] {
  return days.map((d) => ({
    date: d.date,
    short: shortDate(d.date),
    stock1: d.stock1Kg,
    stock2: d.stock2Kg,
    state1: d.state1,
    state2: d.state2,
    plannedKg: d.plannedKg,
    inTransitKg: d.inTransitKg,
    suggestedKg: d.suggestedKg,
  }));
}

/** Ngày bấm được trên biểu đồ (AC-POS-01.107): chỉ ngày server trả có kế hoạch giao (`plannedKg` ≠ 0); nhãn lạ hoặc ngày khác → null. */
export function plannedDayOf(rows: readonly Pick<ProjectionChartRow, 'date' | 'plannedKg'>[], label: unknown): string | null {
  return rows.find((r) => r.date === label && r.plannedKg !== 0)?.date ?? null;
}

/** Các ngày có lịch giao theo thứ tự ngày (AC-POS-01.117, .118): dấu ▲ trên biểu đồ và dòng liên kết ngày. Chỉ chọn theo `plannedKg` server trả (G3). */
export function plannedDates(days: readonly { date: string; plannedKg: number }[]): string[] {
  return days.filter((d) => d.plannedKg !== 0).map((d) => d.date);
}

/** Số ngày hiện trực tiếp trên dòng "Lịch giao"; phần còn lại gộp thành "+N" (AC-POS-01.118). */
export const PLAN_DAY_LIMIT = 5;

/** Vạch "mức an toàn" chỉ vẽ khi server trả một số hữu hạn; không có thì null (không tự suy ra ngưỡng). */
export function safetyLineValue(safetyKg: number | null | undefined): number | null {
  return typeof safetyKg === 'number' && Number.isFinite(safetyKg) ? safetyKg : null;
}

/** Một đoạn liên tiếp các ngày cùng trạng thái rủi ro (vùng tô nền). */
export interface RiskRun {
  from: string;
  to: string;
  state: Exclude<ProjectionCellState, 'OK'>;
}

/** Gom các ngày liên tiếp có cùng trạng thái ≠ OK của một tầng thành đoạn, theo thứ tự ngày. */
export function riskRuns(rows: readonly ProjectionChartRow[], tier: 1 | 2): RiskRun[] {
  const out: RiskRun[] = [];
  let cur: RiskRun | null = null;
  for (const r of rows) {
    const s = tier === 1 ? r.state1 : r.state2;
    if (s === 'OK') {
      cur = null;
      continue;
    }
    if (cur && cur.state === s) cur.to = r.date;
    else {
      cur = { from: r.date, to: r.date, state: s };
      out.push(cur);
    }
  }
  return out;
}

/** Ngày có sự kiện (giao, TO đến, đề xuất) hay không: dùng cho tooltip. */
export const hasEvent = (r: Pick<ProjectionChartRow, 'plannedKg' | 'inTransitKg' | 'suggestedKg'>): boolean =>
  r.plannedKg !== 0 || r.inTransitKg !== 0 || r.suggestedKg !== 0;

/** Số liệu cho văn bản thay thế: số ngày theo trạng thái của từng tầng và điểm tồn thấp nhất của tầng 1 (chọn, không tính). */
export interface ProjectionChartStats {
  days: number;
  negative1: number;
  below1: number;
  negative2: number;
  below2: number;
  lowest1: { date: string; kg: number } | null;
}

export function projectionChartStats(rows: readonly ProjectionChartRow[]): ProjectionChartStats {
  let lowest1: ProjectionChartStats['lowest1'] = null;
  for (const r of rows) if (lowest1 === null || r.stock1 < lowest1.kg) lowest1 = { date: r.date, kg: r.stock1 };
  const count = (pick: (r: ProjectionChartRow) => ProjectionCellState, s: ProjectionCellState) => rows.filter((r) => pick(r) === s).length;
  return {
    days: rows.length,
    negative1: count((r) => r.state1, 'NEGATIVE'),
    below1: count((r) => r.state1, 'BELOW_SAFETY'),
    negative2: count((r) => r.state2, 'NEGATIVE'),
    below2: count((r) => r.state2, 'BELOW_SAFETY'),
    lowest1,
  };
}
