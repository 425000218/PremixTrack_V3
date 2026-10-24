// Ghép dòng TO từ SP với trạng thái hiển thị, tuổi và cờ đi lâu (domain transferStatus.ts). Dùng chung cho danh sách và chi tiết.
import { isLongTransit, lineDisplayStatus, transitAgeDays, type LineDisplayStatus } from '../domain/transferStatus.js';
import type { TransferContext, TransferLine } from '../ports.js';

export interface TransferLineView extends TransferLine {
  /** Trạng thái hiển thị tại ngày chốt mới nhất (BR-43). */
  displayStatus: LineDisplayStatus;
  /** Số ngày đã đi đường (BR-44); null khi không đang đi đường. */
  transitAgeDays: number | null;
  /** BR-44: đi đường từ N ngày trở lên. */
  longTransit: boolean;
}

export function toTransferLineView(line: TransferLine, context: TransferContext): TransferLineView {
  // Chưa nạp ngày chốt nào: dùng ngày của chính lần nạp ghi dòng này (không xảy ra khi danh sách có dòng).
  const snapshot = context.snapshotDate ?? line.batchSnapshotDate;
  const facts = { transferStatus: line.transferStatus, shippedDate: line.shippedDate, receivedDate: line.receivedDate };
  const age = transitAgeDays(facts, snapshot);
  return {
    ...line,
    displayStatus: lineDisplayStatus(facts, snapshot),
    transitAgeDays: age,
    longTransit: isLongTransit(age, context.transitAlertDays),
  };
}
