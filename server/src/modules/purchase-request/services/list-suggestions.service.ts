// Use case: gợi ý mua (US-SUP-07; BR-25, BR-25a, đặc tả 5.8). Lấy KẾT QUẢ vị thế đã tính (LoadPositionRowsService, không tính lại DOI,
// mức, tiêu hao), gọi suggestPurchaseQty (nơi duy nhất tính lượng; G3), trừ đề nghị mua đang SENT, đề nghị điều chuyển SENT đến cặp (BR-62), TO Created đến cặp (BR-69) và hàng đang đi đường (Q-110), rồi chỉ giữ dòng gợi ý > 0.
// NCC điền sẵn = NCC của dòng PO Pending gần nhất (BR-27d, mức đầu); ngày cần điền sẵn = ngày hết hàng, sớm hơn hôm nay → hôm nay.
// Phạm vi nhà máy (G5): LoadPositionRowsService kiểm; đề nghị SENT cũng chỉ cộng trong phạm vi của người gọi.
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError } from '../../../common/errors.js';
import { buildPageMeta, paginateArray, type PageMeta, type PageRequest } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { AlertLevel } from '../../position/domain/calculatePosition.js';
import { suggestPurchaseQty } from '../../position/domain/suggestPurchaseQty.js';
import { LoadPositionRowsService, pairKey } from '../../position/services/load-position-rows.service.js';
import { NO_SNAPSHOT_YET } from '../../position/services/resolve-snapshot-date.js';
import { prefillNeedBy } from '../domain/requestRules.js';
import { PURCHASE_REQUEST_REPOSITORY, type PurchaseRequestRepository } from '../ports.js';
import { filterSuggestions, sortSuggestions, type SuggestionRow, type SuggestionSortColumn } from './suggestion-query.js';

export { FACTORY_OUT_OF_SCOPE } from '../../position/services/load-position-rows.service.js';

export interface ListSuggestionsInput {
  user: AuthUser;
  page: PageRequest;
  /** Bỏ trống → ngày chốt mới nhất. */
  snapshotDate?: string;
  factoryId?: number;
  /** Chỉ một nguyên liệu (đề xuất nguồn điều chuyển lấy lượng thiếu BR-25a, BR-62 của đúng cặp, F09). */
  materialId?: number;
  level?: AlertLevel;
}

@Injectable()
export class ListSuggestionsService {
  constructor(
    @Inject(LoadPositionRowsService) private readonly loader: LoadPositionRowsService,
    @Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ListSuggestionsInput): Promise<{ items: SuggestionRow[]; meta: PageMeta }> {
    const { user, page } = input;
    const loaded = await this.loader.execute({ user, snapshotDate: input.snapshotDate, factoryId: input.factoryId, materialId: input.materialId, withSourceShortage: true });
    if (loaded === null) throw new NotFoundError(NO_SNAPSHOT_YET);

    // Tổng đề nghị SENT theo cặp (BR-25a). Số đề nghị đang chờ nhỏ nên lấy hết một lần.
    const scope = factoryScope(user);
    const { items: sent } = await this.requests.list({
      status: 'SENT',
      factoryId: input.factoryId,
      onlyUserId: scope === null ? null : user.userId,
      sort: 'createdAt',
      order: 'desc',
      offset: 0,
      limit: null,
    });
    const sentKgOf = new Map<string, number>();
    for (const r of sent) {
      const key = pairKey(r.factoryId, r.materialId);
      sentKgOf.set(key, (sentKgOf.get(key) ?? 0) + r.requestedQtyKg);
    }

    const today = this.clock.today();
    const { criticalDays, warningDays } = loaded.config;
    const rows: SuggestionRow[] = [];
    for (const r of loaded.rows) {
      const key = pairKey(r.factoryId, r.materialId);
      const sentKg = sentKgOf.get(key) ?? 0;
      const transferInboundKg = loaded.transferInbound.get(key) ?? 0;
      const plannedTransferInKg = loaded.plannedTransferIn.get(key) ?? 0;
      const s = suggestPurchaseQty({
        doiExact: r.doiExact,
        dailyKg: r.dailyKg,
        criticalDays,
        warningDays,
        poPendingKg: r.poPendingKg,
        sentKg,
        transferInboundKg,
        plannedTransferInKg,
        inTransitKg: r.inTransitKg,
      });
      if (s.suggestedKg <= 0) continue; // bằng 0 thì không hiện (BR-25a)
      const supplier = loaded.lastSuppliers.get(key) ?? null;
      rows.push({
        snapshotDate: loaded.snapshotDate,
        factoryId: r.factoryId,
        factoryCode: r.factoryCode,
        factoryName: r.factoryName,
        materialId: r.materialId,
        materialCode: r.materialCode,
        materialName: r.materialName,
        level: r.level,
        doi: r.doi,
        dailyKg: r.dailyKg,
        coverDays: s.coverDays,
        baseKg: s.baseKg,
        poPendingKg: r.poPendingKg,
        sentKg,
        transferInboundKg,
        plannedTransferInKg,
        inTransitKg: r.inTransitKg,
        suggestedKg: s.suggestedKg,
        stockoutDate: r.stockoutDate,
        sourceShortageKg: loaded.sourceShortages.get(key) ?? null,
        supplierId: supplier?.supplierId ?? null,
        supplierName: supplier?.supplierName ?? null,
        supplierShortName: supplier?.supplierShortName ?? null,
        needByDate: prefillNeedBy(r.stockoutDate, today),
      });
    }

    const filtered = filterSuggestions(rows, { level: input.level, search: page.search });
    // Controller đã giới hạn sort theo SUGGESTION_SORT_COLUMNS; mặc định: mức nặng trước.
    const sorted = sortSuggestions(filtered, (page.sort as SuggestionSortColumn | undefined) ?? 'level', page.sort ? page.order : 'asc');
    const { items } = paginateArray(sorted, page);
    return { items, meta: buildPageMeta(page, sorted.length) };
  }
}
