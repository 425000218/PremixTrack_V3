// Dòng nháp của lưới Kế hoạch giao và cách nút "Đề xuất" điền vào lưới (F04c, BR-36b, đặc tả 5.7). Hàm thuần, không gọi API.
// Quy tắc: PO đã có dòng trong lưới → điền vào ô TRỐNG của dòng đó (ô đã có số giữ nguyên); ngược lại → dòng nháp mới. Bấm lại: bỏ nháp cũ rồi điền lại.
// Không tính gì về tồn hay lịch: mọi số do server trả (G3). Lời giải thích và ghi chú KHÔNG cất thành chữ trong nháp: nháp giữ dữ liệu có cấu trúc
// (lần giao đề xuất, vị trí ô, số PO) và chữ được dựng lúc vẽ theo ngôn ngữ đang chọn (US-ALL-04), nên đổi ngôn ngữ khi lưới đang sửa dở vẫn đúng.
import type { Formatters, Messages } from '../i18n';
import type { NewLine } from './AddLineDialog';
import type { PairSuggestion, PlanSuggestions, SuggestedDelivery } from './deliveryPlanApi';

export interface DraftLine extends NewLine {
  key: string;
  /** Ô nhập, chuỗi tấn; '' = ô trống. */
  cells: string[];
  received: number[];
  /** null = dòng mới chưa lưu. */
  short: number[] | null;
  /** true: dòng nháp do "Đề xuất" tạo, chưa lưu. */
  draft?: boolean;
  /** Ô (chỉ số ngày) do "Đề xuất" điền → lần giao đề xuất tương ứng; lời giải thích dựng bằng explainLines. */
  hints?: Record<number, SuggestedDelivery>;
}

const DAY_MS = 86_400_000;
const dayIndex = (weekStart: string, date: string) => Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${weekStart}T00:00:00Z`)) / DAY_MS);
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

/** Lời giải thích của một lần giao đề xuất: mốc, trễ hay không, tồn trước giao, lượng một chuyến và nguồn, số chuyến, PO còn lại, DOI sau giao. */
export function explainLines(t: Messages, fmt: Formatters, d: SuggestedDelivery): string[] {
  const e = t.deliveryPlans.explain;
  const num = (v: number) => fmt.dec(v, 3);
  return [
    e.milestone(dm(d.milestoneDate), d.late),
    e.stockBefore(num(d.stockBeforeTons), num(d.dailyTons)),
    e.unit(num(d.unitTons), e.unitSource[d.unitSource], d.k, d.tons < d.k * d.unitTons ? num(d.tons) : null),
    e.poRemaining(num(d.poRemainingAfterTons)),
    e.doiAfter(num(d.doiAfter)),
  ];
}

export interface ApplyResult {
  rows: DraftLine[];
  filled: number;
  /** Ô đã có số nên giữ số cũ, bỏ đề xuất: nhãn "nhà máy · NL · dd/MM" (mã và ngày, không phụ thuộc ngôn ngữ). */
  kept: string[];
  /** Dòng PO không có nhà cung cấp nên không tạo được dòng. */
  skipped: { where: string; poNumber: string }[];
}

/** Điền đề xuất vào lưới hiện tại. `supplierName` tra tên NCC theo id; `newKey` sinh khóa dòng mới. */
export function applySuggestions(
  current: DraftLine[],
  sug: PlanSuggestions,
  supplierName: (id: number) => string | undefined,
  newKey: () => string,
  supplierShortName: (id: number) => string | null | undefined = () => null,
): ApplyResult {
  // Bấm lại: bỏ dòng nháp chưa lưu và xóa các ô nháp đã điền ở dòng cũ
  let rows = current
    .filter((r) => !r.draft)
    .map((r) => (r.hints ? { ...r, cells: r.cells.map((c, d) => (r.hints![d] !== undefined ? '' : c)), hints: undefined } : r));
  const out: ApplyResult = { rows, filled: 0, kept: [], skipped: [] };
  for (const pair of sug.pairs) {
    for (const del of pair.deliveries) {
      const day = dayIndex(sug.weekStart, del.date);
      if (day < 0 || day > 6) continue;
      for (const l of del.lines) {
        const where = `${pair.factoryCode} · ${pair.materialCode} · ${dm(del.date)}`;
        if (l.supplierId === null) {
          out.skipped.push({ where, poNumber: l.poNumber });
          continue;
        }
        const idx = rows.findIndex((r) => r.factoryId === pair.factoryId && r.materialId === pair.materialId && r.supplierId === l.supplierId && r.poNumber === l.poNumber);
        if (idx >= 0) {
          const target = rows[idx];
          if (target.cells[day] !== '') {
            out.kept.push(where);
            continue;
          }
          rows = rows.map((r, i) => (i === idx ? { ...r, cells: r.cells.map((c, d) => (d === day ? String(l.tons) : c)), hints: { ...r.hints, [day]: del } } : r));
        } else {
          rows = [...rows, newDraftLine(pair, l.supplierId, l.supplierCode, supplierName(l.supplierId), supplierShortName(l.supplierId) ?? null, l.poNumber, day, String(l.tons), del, newKey())];
        }
        out.filled += 1;
      }
    }
  }
  out.rows = rows;
  return out;
}

function newDraftLine(pair: PairSuggestion, supplierId: number, supplierCode: string | null, name: string | undefined, shortName: string | null, poNumber: string, day: number, tons: string, hint: SuggestedDelivery, key: string): DraftLine {
  return {
    key,
    factoryId: pair.factoryId,
    factoryCode: pair.factoryCode,
    materialId: pair.materialId,
    materialCode: pair.materialCode,
    materialName: pair.materialName,
    supplierId,
    supplierCode: supplierCode ?? String(supplierId),
    supplierName: name ?? supplierCode ?? String(supplierId),
    supplierShortName: shortName,
    poNumber,
    note: null,
    cells: Array.from({ length: 7 }, (_, d) => (d === day ? tons : '')),
    received: Array(7).fill(0),
    short: null,
    draft: true,
    hints: { [day]: hint },
  };
}

/** Số ô đang có số mà do "Đề xuất" điền (AC-DEL-03.24): đếm từ `hints` của nháp, không tính số nghiệp vụ (G3). Ô người dùng đã gõ đè thành rỗng thì không tính. */
export function countSuggestedCells(rows: readonly DraftLine[]): number {
  let n = 0;
  for (const r of rows) {
    if (!r.hints) continue;
    for (const d of Object.keys(r.hints)) if ((r.cells[Number(d)] ?? '').trim() !== '') n++;
  }
  return n;
}
