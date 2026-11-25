// Gọi API Tồn bị khóa (F06): GET /blocks, POST /blocks, POST /blocks/:id/release. Quy tắc BR-28, BR-28a do server kiểm;
// giao diện chỉ hiện lỗi 400 / 403 / 409 server trả về, không tự tính tồn khả dụng.
import { apiGet, apiRequest, type ApiSuccess } from '../api/client';

export type BlockStatus = 'ACTIVE' | 'RELEASED';

export interface Block {
  blockId: number;
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  materialId: number;
  materialCode: string;
  materialName: string;
  blockedKg: number;
  reason: string | null;
  startDate: string;
  endDate: string | null;
  status: BlockStatus;
  createdByName: string;
  createdAt: string;
  releasedByName: string | null;
  releasedAt: string | null;
}

/** Số tóm tắt cho 3 thẻ (GET /blocks/summary): server đếm và cộng, giao diện chỉ hiển thị (G3). */
export interface BlockSummary {
  activeCount: number;
  activeKg: number;
  releasedCount: number;
}

export interface NewBlockInput {
  factoryId: number;
  materialId: number;
  blockedKg: number;
  reason: string | null;
  startDate: string;
}

export function listBlocks(queryString: string, signal?: AbortSignal): Promise<ApiSuccess<Block[]>> {
  return apiGet<Block[]>(`/blocks?${queryString}`, signal);
}

export async function getBlockSummary(queryString: string, signal?: AbortSignal): Promise<BlockSummary> {
  return (await apiGet<BlockSummary>(`/blocks/summary?${queryString}`, signal)).data;
}

export async function createBlock(input: NewBlockInput): Promise<Block> {
  return (await apiRequest<Block>('POST', '/blocks', { body: input })).data;
}

export async function releaseBlock(blockId: number, endDate: string, note: string | null): Promise<Block> {
  return (await apiRequest<Block>('POST', `/blocks/${blockId}/release`, { body: { endDate, ...(note ? { note } : {}) } })).data;
}
