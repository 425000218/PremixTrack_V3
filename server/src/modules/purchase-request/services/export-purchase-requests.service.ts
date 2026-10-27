// Use case: xuất Excel các đề nghị đã chọn (US-SUP-07; BR-27, đặc tả 5.8). Kiểm danh sách id (400), lấy qua usp_PurchaseRequest_GetForExport
// (SP lọc phạm vi nhà máy theo G5), thiếu bất kỳ id nào → 404 (không xuất file thiếu dòng), dựng xlsx ở ứng dụng, ghi nhật ký xuất.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { NotFoundError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, factoryScope } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { MAX_CREATE_LINES } from '../domain/requestRules.js';
import { PURCHASE_REQUEST_REPOSITORY, REQUEST_WORKBOOK_BUILDER, type PurchaseRequestRepository, type RequestWorkbookBuilder } from '../ports.js';

export const MAX_EXPORT_IDS = MAX_CREATE_LINES;
export const EXPORT_NOT_FOUND = 'Có đề nghị không tồn tại hoặc ngoài phạm vi được giao';
export const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ExportPurchaseRequestsInput {
  user: SessionUser;
  ipAddress: string | null;
  ids: readonly number[];
}

export interface ExportedFile {
  fileName: string;
  content: Buffer;
  rowCount: number;
}

@Injectable()
export class ExportPurchaseRequestsService {
  constructor(
    @Inject(PURCHASE_REQUEST_REPOSITORY) private readonly requests: PurchaseRequestRepository,
    @Inject(REQUEST_WORKBOOK_BUILDER) private readonly workbook: RequestWorkbookBuilder,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ExportPurchaseRequestsInput): Promise<ExportedFile> {
    const ids = [...new Set(input.ids)];
    if (ids.length === 0 || ids.length > MAX_EXPORT_IDS || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new ValidationError('Danh sách đề nghị cần xuất không hợp lệ', [{ field: 'ids', message: `Mảng 1 → ${MAX_EXPORT_IDS} mã số nguyên dương` }]);
    }

    const user = toAuthUser(input.user);
    const scope = factoryScope(user);
    const found = (await this.requests.getByIds(ids, scope === null ? null : user.userId)).filter((r) => canAccessFactory(user, r.factoryId));
    if (found.length !== ids.length) throw new NotFoundError(EXPORT_NOT_FOUND);

    const content = this.workbook.build(found);
    const codes = found.map((r) => r.requestCode);
    // Nhật ký ≤ 1000 ký tự (BR-53): bỏ bớt mã khi nhiều, giữ số dòng.
    let detail = JSON.stringify({ count: found.length, codes });
    for (let n = codes.length; detail.length > 1000 && n > 0; n--) detail = JSON.stringify({ count: found.length, codes: codes.slice(0, n), truncated: true });
    await this.audit.write({
      userId: input.user.userId,
      username: input.user.username,
      action: 'purchase-request.export',
      entityType: 'fact_Purchase_Request',
      entityKey: found.length === 1 ? String(found[0].requestId) : null,
      result: 'SUCCESS',
      detail,
      ipAddress: input.ipAddress,
    });
    return { fileName: `de-nghi-mua-${this.clock.today()}.xlsx`, content, rowCount: found.length };
  }
}
