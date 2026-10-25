// Kiểm chéo bộ 5 file sau khi ghi (BR-15d): chạy TRONG transaction của ImportDailySetService, đọc thêm số đã có trên CSDL,
// ghi cảnh báo vào sys_Data_Quality_Issue. Không chặn nạp. Chép logic từ PremixTrack-FE DailySetQualityCheck.
// Mức: mọi cảnh báo là WARNING như bản FE (Q-004 chưa chốt, chọn phương án (a)); đổi mức sau chỉ sửa QUALITY_SEVERITY.
// Cảnh báo gắn vào lần nạp của file "bị kiểm": MOV_BALANCE, CLOSED_EQ_SOH → MOVEMENT; POR_EQ_RECEIVE → POR;
// TRANSIT_EQ_TO → TRANSFER; BAG_MULTIPLE → PO_PENDING hoặc POR.
import {
  checkBagMultiple,
  checkClosedEqualsSoh,
  checkMovementBalance,
  checkPorEqualsReceive,
  checkTransitEqualsTransfers,
  QUALITY_RULES,
  receiveWindow,
  type QualityIssue,
  type QualityRule,
} from '../domain/qualityChecks.js';
import type { ImportTransaction, QualityIssueWrite } from '../ports.js';
import type { MovementAnalysis, OnHandAnalysis, PoPendingAnalysis, PoReceiptAnalysis, TransferAnalysis } from './daily-set-analyzer.js';

/** Q-004 (a): giữ WARNING cho mọi cảnh báo kiểm chéo, như bản FE. */
export const QUALITY_SEVERITY: QualityIssueWrite['severity'] = 'WARNING';

export interface QualityCheckInput {
  snapshotDate: string;
  onHand: OnHandAnalysis;
  movement: MovementAnalysis;
  poPending: PoPendingAnalysis;
  poReceipt: PoReceiptAnalysis;
  transfer: TransferAnalysis;
  batchIds: { MOVEMENT: number; PO_PENDING: number; POR: number; TRANSFER: number };
  /** MaterialID → kg mỗi bao (BAG_MULTIPLE). */
  bagKgByMaterial: ReadonlyMap<number, number>;
}

export interface QualityCheckResult {
  /** Tổng số cảnh báo kiểm chéo đã ghi. */
  warnings: number;
  byRule: Record<QualityRule, number>;
  /** Quy tắc không kiểm được với bộ này (POR_EQ_RECEIVE khi không tách được số Receive của ngày, AC-T12.02). */
  skipped: QualityRule[];
}

const toWrite = (issues: QualityIssue[]): QualityIssueWrite[] =>
  issues.map((i) => ({ ruleCode: i.ruleCode, severity: QUALITY_SEVERITY, factoryId: i.factoryId, materialId: i.materialId, detail: i.detail.slice(0, 1000) }));

export async function runDailySetQualityChecks(tx: ImportTransaction, input: QualityCheckInput): Promise<QualityCheckResult> {
  const { snapshotDate: c, batchIds } = input;
  const skipped: QualityRule[] = [];

  const movementIssues = [
    ...checkMovementBalance(input.movement.records),
    ...checkClosedEqualsSoh(input.movement.records, input.onHand.records),
  ];

  let porIssues: QualityIssue[] = [];
  const previous = await tx.getPreviousMovement(c);
  const window = receiveWindow(c, previous.previousDate);
  if (window) {
    porIssues = checkPorEqualsReceive({
      window,
      current: input.movement.records,
      previous: window.basis === 'DIFF' ? previous.rows : [],
      receipts: await tx.getReceiptsBetween(window.fromDate, window.toDate),
    });
  } else {
    skipped.push('POR_EQ_RECEIVE');
  }
  porIssues.push(
    ...checkBagMultiple(
      input.poReceipt.records.map((r) => ({ factoryId: r.factoryId, materialId: r.materialId, qtyKg: r.receivedQtyKg, label: `POR ${r.receiptNumber}` })),
      input.bagKgByMaterial,
    ),
  );

  const poPendingIssues = checkBagMultiple(
    input.poPending.records.map((r) => ({ factoryId: r.factoryId, materialId: r.materialId, qtyKg: r.orderedQtyKg, label: `${r.docType} ${r.poNumber}` })),
    input.bagKgByMaterial,
  );
  const transferIssues = checkTransitEqualsTransfers(input.onHand.transit, input.transfer.records);

  await tx.writeQualityIssues(batchIds.MOVEMENT, toWrite(movementIssues));
  await tx.writeQualityIssues(batchIds.PO_PENDING, toWrite(poPendingIssues));
  await tx.writeQualityIssues(batchIds.POR, toWrite(porIssues));
  await tx.writeQualityIssues(batchIds.TRANSFER, toWrite(transferIssues));

  const all = [...movementIssues, ...poPendingIssues, ...porIssues, ...transferIssues];
  const byRule = Object.fromEntries(QUALITY_RULES.map((r) => [r, 0])) as Record<QualityRule, number>;
  for (const i of all) byRule[i.ruleCode]++;
  return { warnings: all.length, byRule, skipped };
}
