// Kiểm chéo giữa các file của một bộ ngày chốt (BR-15d): chỉ ghi cảnh báo, không chặn nạp.
// Dung sai = số hạng cộng trừ × 0,5 kg vì mỗi số đã làm tròn kg khi nạp (BR-01a, Q-023). Hàm thuần.
import type { MovementQuantities, MovementRecord } from './movement.js';
import type { SohRecord } from './onHand.js';
import { pairKey } from './referenceData.js';
import type { TransferRecord } from './transfer.js';

export const QUALITY_RULES = ['MOV_BALANCE', 'CLOSED_EQ_SOH', 'POR_EQ_RECEIVE', 'TRANSIT_EQ_TO', 'BAG_MULTIPLE'] as const;
export type QualityRule = (typeof QUALITY_RULES)[number];

export interface QualityIssue {
  ruleCode: QualityRule;
  factoryId: number | null;
  materialId: number | null;
  detail: string;
}

/** Lượng theo cặp (nhà máy, NL). */
export interface PairQty {
  factoryId: number;
  materialId: number;
  qtyKg: number;
}

const tolerance = (terms: number) => terms * 0.5;
const fmt = (n: number) => n.toLocaleString('en-US');

/** Cộng dồn lượng và số hạng theo cặp. */
function sumByPair(items: PairQty[]): Map<string, PairQty & { terms: number }> {
  const out = new Map<string, PairQty & { terms: number }>();
  for (const i of items) {
    const key = pairKey(i.factoryId, i.materialId);
    const cur = out.get(key);
    if (cur) {
      cur.qtyKg += i.qtyKg;
      cur.terms += 1;
    } else out.set(key, { ...i, terms: 1 });
  }
  return out;
}

/** MOV_BALANCE: Begin + Receive + Transfer In − Wip Issue − Transfer Out + Adjust = Closed (số MTD). */
export function checkMovementBalance(records: MovementRecord[]): QualityIssue[] {
  const issues: QualityIssue[] = [];
  for (const r of records) {
    const q = r.qty;
    const expected = q.begin + q.receive + q.transferIn - q.wipIssue - q.transferOut + q.adjust;
    const diff = q.closed - expected;
    if (Math.abs(diff) > tolerance(7)) {
      issues.push({
        ruleCode: 'MOV_BALANCE',
        factoryId: r.factoryId,
        materialId: r.materialId,
        detail: `Begin ${fmt(q.begin)} + Receive ${fmt(q.receive)} + Transfer In ${fmt(q.transferIn)} − Wip Issue ${fmt(q.wipIssue)} − Transfer Out ${fmt(q.transferOut)} + Adjust ${fmt(q.adjust)} = ${fmt(expected)} ≠ Closed ${fmt(q.closed)} (lệch ${fmt(diff)} kg)`,
      });
    }
  }
  return issues;
}

/** CLOSED_EQ_SOH: Closed của Movement = SOH RAW của On Hand theo cặp; thiếu dòng một bên = 0 (BR-15c). */
export function checkClosedEqualsSoh(movement: MovementRecord[], soh: SohRecord[]): QualityIssue[] {
  const closed = new Map(movement.map((m) => [pairKey(m.factoryId, m.materialId), m]));
  const onHand = new Map(soh.map((s) => [pairKey(s.factoryId, s.materialId), s]));
  const issues: QualityIssue[] = [];
  for (const key of new Set([...closed.keys(), ...onHand.keys()])) {
    const m = closed.get(key);
    const s = onHand.get(key);
    const closedKg = m?.qty.closed ?? 0;
    const sohKg = s?.sohKg ?? 0;
    if (Math.abs(closedKg - sohKg) > tolerance(2)) {
      issues.push({
        ruleCode: 'CLOSED_EQ_SOH',
        factoryId: (m ?? s)!.factoryId,
        materialId: (m ?? s)!.materialId,
        detail: `Closed (Movement) ${m ? fmt(closedKg) : 'không có dòng'} ≠ SOH RAW (On Hand) ${s ? fmt(sohKg) : 'không có dòng'} (lệch ${fmt(closedKg - sohKg)} kg)`,
      });
    }
  }
  return issues;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

export interface ReceiveWindow {
  /** Khoảng ngày nhận [fromDate, toDate] mà số Receive phủ. */
  fromDate: string;
  toDate: string;
  /** DIFF: MTD(C) − MTD(ngày chốt trước cùng tháng); MTD: C là ngày 1 của tháng, MTD là số của đúng ngày C. */
  basis: 'DIFF' | 'MTD';
}

/**
 * Khoảng ngày mà số Receive của bộ ngày chốt C phủ (BR-15a). `previousSnapshotDate`: ngày chốt Movement gần nhất
 * trước C trên CSDL, bất kể tháng. Không có ngày chốt trước cùng tháng và C không phải ngày 1 → MTD gộp nhiều ngày
 * mà không biết phiếu nhập của các ngày đó → null (không kiểm, tránh báo lệch giả; AC-T12.02).
 */
export function receiveWindow(snapshotDate: string, previousSnapshotDate: string | null): ReceiveWindow | null {
  if (previousSnapshotDate && previousSnapshotDate.slice(0, 7) === snapshotDate.slice(0, 7) && previousSnapshotDate < snapshotDate) {
    return { fromDate: addDays(previousSnapshotDate, 1), toDate: snapshotDate, basis: 'DIFF' };
  }
  if (snapshotDate.endsWith('-01')) return { fromDate: snapshotDate, toDate: snapshotDate, basis: 'MTD' };
  return null;
}

export interface PorReceiveInput {
  window: ReceiveWindow;
  /** Movement của C (MTD). */
  current: MovementRecord[];
  /** Movement của ngày chốt trước cùng tháng; rỗng khi `window.basis = MTD`. */
  previous: Pick<MovementRecord, 'factoryId' | 'materialId' | 'qty'>[];
  /** Mỗi phiếu nhập (POR) có ngày nhận trong khoảng. */
  receipts: PairQty[];
}

/** POR_EQ_RECEIVE: tổng POR của khoảng ngày = Receive của khoảng đó (MTD hôm nay − MTD ngày chốt trước). */
export function checkPorEqualsReceive(input: PorReceiveInput): QualityIssue[] {
  const receive = (rows: { factoryId: number; materialId: number; qty: Pick<MovementQuantities, 'receive'> }[]) =>
    new Map(rows.map((r) => [pairKey(r.factoryId, r.materialId), r]));
  const cur = receive(input.current);
  const prev = receive(input.previous);
  const por = sumByPair(input.receipts);
  const mtdTerms = input.window.basis === 'DIFF' ? 2 : 1;
  const range =
    input.window.fromDate === input.window.toDate ? input.window.toDate : `${input.window.fromDate} → ${input.window.toDate}`;

  const issues: QualityIssue[] = [];
  for (const key of new Set([...cur.keys(), ...prev.keys(), ...por.keys()])) {
    const c = cur.get(key);
    const p = prev.get(key);
    const r = por.get(key);
    const received = (c?.qty.receive ?? 0) - (p?.qty.receive ?? 0);
    const porKg = r?.qtyKg ?? 0;
    if (Math.abs(received - porKg) > tolerance(mtdTerms + (r?.terms ?? 0))) {
      const at = (c ?? p ?? r)!;
      issues.push({
        ruleCode: 'POR_EQ_RECEIVE',
        factoryId: at.factoryId,
        materialId: at.materialId,
        detail: `Tổng POR ${range} ${fmt(porKg)} (${r?.terms ?? 0} phiếu) ≠ Receive của Movement ${fmt(received)} (lệch ${fmt(porKg - received)} kg)`,
      });
    }
  }
  return issues;
}

/** TRANSIT_EQ_TO: SOH TRANSIT của kho = tổng Shipped Qty các TO trạng thái Shipped xuất từ kho đó, theo NL. */
export function checkTransitEqualsTransfers(transit: PairQty[], transfers: TransferRecord[]): QualityIssue[] {
  const onHand = sumByPair(transit);
  const shipped = sumByPair(
    transfers
      .filter((t) => t.status === 'Shipped')
      .map((t) => ({ factoryId: t.fromFactoryId, materialId: t.materialId, qtyKg: t.qty.shipped })),
  );
  const issues: QualityIssue[] = [];
  for (const key of new Set([...onHand.keys(), ...shipped.keys()])) {
    const o = onHand.get(key);
    const s = shipped.get(key);
    const diff = (o?.qtyKg ?? 0) - (s?.qtyKg ?? 0);
    if (Math.abs(diff) > tolerance((o?.terms ?? 0) + (s?.terms ?? 0))) {
      const at = (o ?? s)!;
      issues.push({
        ruleCode: 'TRANSIT_EQ_TO',
        factoryId: at.factoryId,
        materialId: at.materialId,
        detail: `SOH TRANSIT ${fmt(o?.qtyKg ?? 0)} ≠ tổng Shipped Qty ${fmt(s?.qtyKg ?? 0)} của ${s?.terms ?? 0} dòng TO đang Shipped xuất từ kho (lệch ${fmt(diff)} kg)`,
      });
    }
  }
  return issues;
}

export interface BagLine extends PairQty {
  /** Mô tả dòng để người xem tìm lại, ví dụ "PO BD/PO/000014216". */
  label: string;
}

/** BAG_MULTIPLE: NL có BagKg → số lượng là bội số bao (số đã làm tròn kg nên so đúng phần dư). */
export function checkBagMultiple(lines: BagLine[], bagKgByMaterial: ReadonlyMap<number, number>): QualityIssue[] {
  const issues: QualityIssue[] = [];
  for (const l of lines) {
    const bag = bagKgByMaterial.get(l.materialId);
    if (!bag) continue;
    const rest = l.qtyKg % bag;
    if (Math.abs(rest) > tolerance(1) && Math.abs(bag - rest) > tolerance(1)) {
      issues.push({
        ruleCode: 'BAG_MULTIPLE',
        factoryId: l.factoryId,
        materialId: l.materialId,
        detail: `${l.label}: ${fmt(l.qtyKg)} kg không phải bội số bao ${fmt(bag)} kg`,
      });
    }
  }
  return issues;
}
