// Dùng chung cho đề xuất nguồn và tạo đề nghị (F09; BR-60, BR-61, BR-62): nạp dữ liệu và gọi domain/transferSuggestion.ts.
// - Vị thế của nguyên liệu ở MỌI nhà máy tại ngày chốt: LoadPositionRowsService (cùng đường tính với bảng vị thế, không tính lại; G3).
// - Cặp có số tồn, tổng đề nghị SENT đi từ từng nhà máy: usp_TransferRequest_LoadSuggestionData.
// - Lượng thiếu của nhà máy nhận = gợi ý mua BR-25a sau BR-62: ListSuggestionsService (suggestPurchaseQty đã trừ PO, đề nghị mua SENT,
//   đề nghị điều chuyển SENT đến, TO Created đến và hàng đang đi đường, Q-110). Cặp không có dòng gợi ý (bằng 0) → thiếu 0.
// Gọi sau khi đã kiểm phạm vi ALL (BR-66): người gọi là ALL nên LoadPositionRowsService trả đủ mọi nhà máy.
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { ListSuggestionsService } from '../../purchase-request/services/list-suggestions.service.js';
import { LoadPositionRowsService, pairKey } from '../../position/services/load-position-rows.service.js';
import { NO_SNAPSHOT_YET } from '../../position/services/resolve-snapshot-date.js';
import { donorSurpluses, suggestTransfers, type DonorFacts, type TransferSuggestionLine } from '../domain/transferSuggestion.js';
import { TRANSFER_REQUEST_REPOSITORY, type TransferRequestRepository } from '../ports.js';

export const RECEIVER_PAIR_NOT_FOUND = 'Cặp nhà máy – nguyên liệu không được theo dõi hoặc không có ở ngày chốt này';

export interface LoadTransferSourcesInput {
  user: AuthUser;
  /** Nhà máy nhận R. */
  factoryId: number;
  materialId: number;
  /** Bỏ trống → ngày chốt mới nhất. */
  snapshotDate?: string;
}

export interface TransferSources {
  snapshotDate: string;
  factoryId: number;
  materialId: number;
  /** Lượng thiếu của nhà máy nhận R (BR-61): gợi ý mua BR-25a sau BR-62. */
  shortageKg: number;
  /** Mọi nhà máy cho đủ điều kiện, kể cả dư 0 (tạo đề nghị kiểm lại với dư này, BR-63). */
  donors: { donor: DonorFacts; surplusKg: number }[];
  /** Các dòng đề xuất (BR-61): dư và thiếu đều > 0, dư lớn xếp trước. */
  lines: TransferSuggestionLine[];
}

@Injectable()
export class LoadTransferSourcesService {
  constructor(
    @Inject(LoadPositionRowsService) private readonly positions: LoadPositionRowsService,
    @Inject(ListSuggestionsService) private readonly suggestions: ListSuggestionsService,
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
  ) {}

  async execute(input: LoadTransferSourcesInput): Promise<TransferSources> {
    const { user, factoryId, materialId } = input;
    const loaded = await this.positions.execute({ user, snapshotDate: input.snapshotDate, materialId });
    if (loaded === null) throw new NotFoundError(NO_SNAPSHOT_YET);
    if (!loaded.rows.some((r) => r.factoryId === factoryId)) throw new NotFoundError(RECEIVER_PAIR_NOT_FOUND);

    const data = await this.requests.loadSuggestionData(loaded.snapshotDate, materialId);
    const hasStock = new Map(data.pairs.map((p) => [p.factoryId, p.sohKg !== null] as const));
    const sentOut = new Map(data.sentOut.map((s) => [s.factoryId, s.sentKg] as const));
    const donorFacts: DonorFacts[] = loaded.rows.map((r) => ({
      factoryId: r.factoryId,
      factoryCode: r.factoryCode,
      factoryName: r.factoryName,
      hasStock: hasStock.get(r.factoryId) ?? false,
      level: r.level,
      availableKg: r.availableKg,
      dailyKgExact: r.dailyKgExact,
      warningDays: r.thresholds.warningDays,
      sentOutKg: sentOut.get(r.factoryId) ?? 0,
      plannedOutKg: loaded.plannedTransferOut.get(pairKey(r.factoryId, r.materialId)) ?? 0,
    }));

    const { items } = await this.suggestions.execute({
      user,
      page: { page: 1, limit: null, offset: 0, order: 'asc' },
      snapshotDate: loaded.snapshotDate,
      factoryId,
      materialId,
    });
    const shortageKg = items.find((i) => i.materialId === materialId)?.suggestedKg ?? 0;

    return {
      snapshotDate: loaded.snapshotDate,
      factoryId,
      materialId,
      shortageKg,
      donors: donorSurpluses(donorFacts, factoryId),
      lines: suggestTransfers({ receiverFactoryId: factoryId, shortageKg, donors: donorFacts }),
    };
  }
}
