// Dùng chung cho đề xuất nguồn (BR-60, BR-61) và luồng Chuyển hàng (BR-71 → BR-73): dựng sự thật của nguyên liệu ở MỌI nhà máy đang theo dõi tại ngày chốt.
// Vị thế lấy từ LoadPositionRowsService (cùng đường tính với bảng vị thế, G3); số tồn và tổng đề nghị SENT đi lấy từ usp_TransferRequest_LoadSuggestionData.
// Gọi sau khi đã kiểm phạm vi ALL (BR-66): người gọi là ALL nên LoadPositionRowsService trả đủ mọi nhà máy.
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { LoadPositionRowsService, pairKey } from '../../position/services/load-position-rows.service.js';
import { NO_SNAPSHOT_YET } from '../../position/services/resolve-snapshot-date.js';
import type { PreviewFacts } from '../domain/manualPreview.js';
import { TRANSFER_REQUEST_REPOSITORY, type TransferRequestRepository } from '../ports.js';

export const RECEIVER_PAIR_NOT_FOUND = 'Cặp nhà máy – nguyên liệu không được theo dõi hoặc không có ở ngày chốt này';

export interface LoadDonorFactsInput {
  user: AuthUser;
  /** Nhà máy của cặp đang xét; cặp không được theo dõi → 404. */
  factoryId: number;
  materialId: number;
  /** Bỏ trống → ngày chốt mới nhất. */
  snapshotDate?: string;
}

export interface LoadedDonorFacts {
  snapshotDate: string;
  /** Kèm ngưỡng hiệu lực từng kho để xem trước (BR-83). */
  donors: PreviewFacts[];
}

@Injectable()
export class LoadDonorFactsService {
  constructor(
    @Inject(LoadPositionRowsService) private readonly positions: LoadPositionRowsService,
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
  ) {}

  async execute(input: LoadDonorFactsInput): Promise<LoadedDonorFacts> {
    const { user, factoryId, materialId } = input;
    const loaded = await this.positions.execute({ user, snapshotDate: input.snapshotDate, materialId });
    if (loaded === null) throw new NotFoundError(NO_SNAPSHOT_YET);
    if (!loaded.rows.some((r) => r.factoryId === factoryId)) throw new NotFoundError(RECEIVER_PAIR_NOT_FOUND);

    const data = await this.requests.loadSuggestionData(loaded.snapshotDate, materialId);
    const hasStock = new Map(data.pairs.map((p) => [p.factoryId, p.sohKg !== null] as const));
    const sentOut = new Map(data.sentOut.map((s) => [s.factoryId, s.sentKg] as const));
    const donors: PreviewFacts[] = loaded.rows.map((r) => ({
      factoryId: r.factoryId,
      factoryCode: r.factoryCode,
      factoryName: r.factoryName,
      hasStock: hasStock.get(r.factoryId) ?? false,
      level: r.level,
      availableKg: r.availableKg,
      dailyKgExact: r.dailyKgExact,
      warningDays: r.thresholds.warningDays,
      thresholds: r.thresholds,
      sentOutKg: sentOut.get(r.factoryId) ?? 0,
      plannedOutKg: loaded.plannedTransferOut.get(pairKey(r.factoryId, r.materialId)) ?? 0,
    }));
    return { snapshotDate: loaded.snapshotDate, donors };
  }
}
