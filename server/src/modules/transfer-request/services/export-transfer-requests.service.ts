// Use case: xuất Excel các đề nghị điều chuyển đã chọn (US-SUP-13; BR-63, BR-66; AC-SUP-13.6). Quyền transfer-request.export kiểm ở Guard;
// phạm vi ALL kiểm ở đây (403). Kiểm danh sách id (400), lấy qua usp_TransferRequest_GetForExport, thiếu bất kỳ id nào → 404 (không xuất file thiếu
// dòng), dựng xlsx ở ứng dụng. Xuất không ghi nhật ký (M14 mục 7).
import { Inject, Injectable } from '@nestjs/common';
import { NotFoundError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { MAX_EXPORT_IDS } from '../domain/requestRules.js';
import { TRANSFER_REQUEST_REPOSITORY, TRANSFER_WORKBOOK_BUILDER, type TransferRequestRepository, type TransferWorkbookBuilder } from '../ports.js';
import { requireAllFactories } from './access.js';

export const EXPORT_NOT_FOUND = 'Có đề nghị không tồn tại';
export const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ExportTransferRequestsInput {
  user: SessionUser;
  ids: readonly number[];
}

export interface ExportedFile {
  fileName: string;
  content: Buffer;
  rowCount: number;
}

@Injectable()
export class ExportTransferRequestsService {
  constructor(
    @Inject(TRANSFER_REQUEST_REPOSITORY) private readonly requests: TransferRequestRepository,
    @Inject(TRANSFER_WORKBOOK_BUILDER) private readonly workbook: TransferWorkbookBuilder,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ExportTransferRequestsInput): Promise<ExportedFile> {
    requireAllFactories(toAuthUser(input.user));
    const ids = [...new Set(input.ids)];
    if (ids.length === 0 || ids.length > MAX_EXPORT_IDS || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new ValidationError('Danh sách đề nghị cần xuất không hợp lệ', [{ field: 'ids', message: `Mảng 1 → ${MAX_EXPORT_IDS} mã số nguyên dương` }]);
    }
    const found = await this.requests.getByIds(ids, null);
    if (found.length !== ids.length) throw new NotFoundError(EXPORT_NOT_FOUND);
    return { fileName: `de-nghi-dieu-chuyen-${this.clock.today()}.xlsx`, content: this.workbook.build(found), rowCount: found.length };
  }
}
