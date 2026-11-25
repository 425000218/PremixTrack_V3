// Use case: số đếm cạnh mục thanh bên (B7). Mỗi số chỉ có khi người gọi có quyền xem mục đó (cùng quyền của mục menu) và đã lọc theo phạm vi
// nhà máy (G5): FACTORY chỉ đếm nhà máy được gán. "Nguy cấp" lấy từ kết quả vị thế đã tính ở domain (LoadPositionRowsService, G3: không tính lại mức);
// hai số đề nghị đếm ở usp_Nav_Counts. Không có quyền → trường là null, không phải 0.
import { Inject, Injectable } from '@nestjs/common';
import { factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import { hasPermission } from '../../auth/domain/permissions.js';
import { LoadPositionRowsService } from '../../position/services/load-position-rows.service.js';
import { NAV_COUNTS_REPOSITORY, type NavCountsRepository } from '../ports.js';

export interface NavCountsView {
  /** Số cặp Nguy cấp ở ngày chốt mới nhất (mục Vị thế); null khi thiếu position.view hoặc chưa nạp ngày chốt nào. */
  positionCritical: number | null;
  /** Số đề nghị điều chuyển SENT (mục Điều chuyển); null khi thiếu transfer.view hoặc transfer-request.view. */
  transfersSent: number | null;
  /** Số đề nghị mua SENT chưa khớp PO (mục Đề nghị mua); null khi thiếu purchase-request.view. */
  purchaseRequestsSent: number | null;
}

@Injectable()
export class GetNavCountsService {
  constructor(
    @Inject(LoadPositionRowsService) private readonly loader: LoadPositionRowsService,
    @Inject(NAV_COUNTS_REPOSITORY) private readonly repository: NavCountsRepository,
  ) {}

  async execute(user: AuthUser): Promise<NavCountsView> {
    const wantPosition = hasPermission(user, 'position.view');
    const wantTransfers = hasPermission(user, 'transfer.view') && hasPermission(user, 'transfer-request.view');
    const wantPurchase = hasPermission(user, 'purchase-request.view');

    const [loaded, facts] = await Promise.all([
      wantPosition ? this.loader.execute({ user }) : Promise.resolve(null),
      wantTransfers || wantPurchase
        ? this.repository.load({
            onlyUserId: factoryScope(user) === null ? null : user.userId,
            includePurchaseRequests: wantPurchase,
            includeTransferRequests: wantTransfers,
          })
        : Promise.resolve({ sentPurchaseRequests: null, sentTransferRequests: null }),
    ]);
    return {
      positionCritical: loaded === null ? null : loaded.rows.filter((r) => r.level === 'CRITICAL').length,
      transfersSent: wantTransfers ? facts.sentTransferRequests : null,
      purchaseRequestsSent: wantPurchase ? facts.sentPurchaseRequests : null,
    };
  }
}
