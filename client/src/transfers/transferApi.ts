// Gọi API tra cứu TO (plan TASK-TO, §5–6): GET /transfers và GET /transfers/:transferNumber. Chỉ đọc (BR-46).
import { apiGet, type ApiSuccess } from '../api/client';

export type TransferStatus = 'Created' | 'Shipped' | 'Received';
export type LineDisplayStatus = 'NOT_SHIPPED' | 'IN_TRANSIT' | 'RECEIVED';
export type TransferDisplayStatus = LineDisplayStatus | 'PARTIAL';

/** Một dòng (số TO, nguyên liệu) như API trả về, đã có trạng thái hiển thị và cờ đi lâu (BR-43, BR-44). */
export interface TransferLine {
  transferId: number;
  transferNumber: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  category: string;
  materialGroup: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  toFactoryId: number;
  toFactoryCode: string;
  transferStatus: TransferStatus;
  displayStatus: LineDisplayStatus;
  shippedDate: string | null;
  receivedDate: string | null;
  transitAgeDays: number | null;
  longTransit: boolean;
  transferQtyKg: number;
  shippedQtyKg: number;
  receivedQtyKg: number;
  postedQtyKg: number;
  batchId: number;
  batchSnapshotDate: string;
  batchImportedAt: string;
}

export interface TransferDetail {
  transferNumber: string;
  fromFactoryId: number;
  fromFactoryCode: string;
  toFactoryId: number;
  toFactoryCode: string;
  displayStatus: TransferDisplayStatus;
  snapshotDate: string | null;
  lines: TransferLine[];
}

export function listTransfers(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<TransferLine[]>> {
  return apiGet<TransferLine[]>(`/transfers?${queryString}`, signal);
}

export async function getTransfer(transferNumber: string, signal?: AbortSignal): Promise<TransferDetail> {
  return (await apiGet<TransferDetail>(`/transfers/${encodeURIComponent(transferNumber)}`, signal)).data;
}
