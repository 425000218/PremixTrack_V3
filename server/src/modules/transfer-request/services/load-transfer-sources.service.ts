// Dùng chung cho đề xuất nguồn và tạo đề nghị (F09; BR-60, BR-61, BR-62): nạp dữ liệu và gọi domain/transferSuggestion.ts.
// - Vị thế của nguyên liệu ở MỌI nhà máy tại ngày chốt: LoadPositionRowsService (cùng đường tính với bảng vị thế, không tính lại; G3).
// - Cặp có số tồn, tổng đề nghị SENT đi từ từng nhà máy: usp_TransferRequest_LoadSuggestionData.
// - Lượng thiếu của nhà máy nhận = gợi ý mua BR-25a sau BR-62: ListSuggestionsService (suggestPurchaseQty đã trừ PO, đề nghị mua SENT,
//   đề nghị điều chuyển SENT đến, TO Created đến và hàng đang đi đường, Q-110). Cặp không có dòng gợi ý (bằng 0) → thiếu 0.
// Gọi sau khi đã kiểm phạm vi ALL (BR-66): người gọi là ALL nên LoadPositionRowsService trả đủ mọi nhà máy.
import { Inject, Injectable } from '@nestjs/common';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import { ListSuggestionsService } from '../../purchase-request/services/list-suggestions.service.js';
import { donorSurpluses, suggestTransfers, type DonorFacts, type TransferSuggestionLine } from '../domain/transferSuggestion.js';
import { LoadDonorFactsService } from './load-donor-facts.service.js';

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
    @Inject(LoadDonorFactsService) private readonly facts: LoadDonorFactsService,
    @Inject(ListSuggestionsService) private readonly suggestions: ListSuggestionsService,
  ) {}

  async execute(input: LoadTransferSourcesInput): Promise<TransferSources> {
    const { user, factoryId, materialId } = input;
    const loaded = await this.facts.execute({ user, factoryId, materialId, snapshotDate: input.snapshotDate });
    const donorFacts = loaded.donors;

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
