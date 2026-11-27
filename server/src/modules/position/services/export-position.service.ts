// Use case: xuất Excel bảng vị thế đang lọc (US-POS-03). Dùng CHÍNH ListPositionService của GET /position (cùng lọc, tìm, sắp xếp,
// phạm vi nhà máy G5, 404 ngày chốt chưa nạp) nhưng lấy mọi trang; không tính lại đại lượng nào (G3). Hàm thuần domain/positionExport
// chọn cột và gắn nhãn, lớp infrastructure ghi file. Chỉ đọc nên không ghi nhật ký (M04). "Bây giờ" lấy từ AppClock (G9).
import { Inject, Injectable } from '@nestjs/common';
import { ValidationError } from '../../../common/errors.js';
import type { PageRequest } from '../../../common/pagination/pagination.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { formatDateTimeIn } from '../../../common/time/format-datetime.js';
import type { AuthUser } from '../../auth/domain/AuthUser.js';
import type { AlertLevel, DataWarning } from '../domain/calculatePosition.js';
import { buildPositionSheet, exportFileName, type ExportColumnKey, type ExportLang } from '../domain/positionExport.js';
import { POSITION_WORKBOOK_BUILDER, type PositionWorkbookBuilder } from '../ports.js';
import { ListPositionService } from './list-position.service.js';

/** Trần số dòng một lần xuất: bảng vị thế vài trăm cặp; quá trần thì yêu cầu lọc hẹp lại thay vì dựng file rất lớn trong bộ nhớ. */
export const MAX_EXPORT_ROWS = 5000;
export const XLSX_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ExportPositionInput {
  user: AuthUser;
  snapshotDate?: string;
  factoryId?: number;
  category?: string;
  materialGroup?: string;
  level?: readonly AlertLevel[];
  flag?: DataWarning;
  blocked?: boolean;
  search?: string;
  sort?: string;
  order: 'asc' | 'desc';
  columns: readonly ExportColumnKey[];
  lang: ExportLang;
}

export interface ExportedPosition {
  fileName: string;
  content: Buffer;
  rowCount: number;
}

@Injectable()
export class ExportPositionService {
  constructor(
    @Inject(ListPositionService) private readonly list: ListPositionService,
    @Inject(POSITION_WORKBOOK_BUILDER) private readonly workbook: PositionWorkbookBuilder,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ExportPositionInput): Promise<ExportedPosition> {
    // limit null = mọi trang; sort, order, search đi cùng bộ lọc như màn hình nên file khớp thứ tự đang xem.
    const page: PageRequest = { page: 1, limit: null, offset: 0, sort: input.sort, order: input.order, search: input.search };
    const { items, snapshotDate } = await this.list.execute({ ...input, page });
    if (items.length > MAX_EXPORT_ROWS) {
      throw new ValidationError(`Có ${items.length} dòng, vượt giới hạn ${MAX_EXPORT_ROWS} dòng mỗi lần xuất; hãy lọc hẹp hơn`, [{ field: 'filter', message: `Tối đa ${MAX_EXPORT_ROWS} dòng` }]);
    }
    const sheet = buildPositionSheet({
      rows: items,
      columns: input.columns,
      lang: input.lang,
      snapshotDate,
      exportedAtText: formatDateTimeIn(this.clock.timeZone, this.clock.now()),
    });
    return { fileName: exportFileName(snapshotDate), content: this.workbook.build(sheet), rowCount: items.length };
  }
}
