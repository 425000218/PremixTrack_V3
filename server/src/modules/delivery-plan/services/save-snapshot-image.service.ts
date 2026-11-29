// Use case: lưu MỘT ảnh "Chụp lịch" (PNG) vào thư mục máy chủ <SNAPSHOT_EXPORT_DIR>/<dd-mm-yyyy>/ (US-DEL-02, AC-DEL-02.11; theo
// SaveSnapshotImageService của bản FE, TASK-050). Quyền delivery-plan.view kiểm ở Guard (như FE: ảnh chỉ gồm chuyến người dùng đã được xem).
// Không ghi CSDL, không ghi sys_Audit_Log (FE không ghi; log truy cập vẫn ghi request). Trình duyệt gửi từng ảnh một.
// Kiểm: nhãn (chặn / \ .. và ký tự cấm → 400), Thứ 2 hợp lệ, nội dung đúng chữ ký PNG, ≤ 8 MB. Tên file, thư mục do server dựng.
// Trả đường dẫn TƯƠNG ĐỐI (không lộ thư mục gốc). Thư mục chưa cấu hình → 409; ghi đĩa lỗi → 424 FOLDER_UNAVAILABLE (thông báo chung).
import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConflictError, FailedDependencyError, PayloadTooLargeError, ValidationError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { isMonday } from '../domain/planRules.js';
import { isAcceptableLabel, isPng, MAX_SNAPSHOT_BYTES, snapshotBaseName, snapshotDayFolder } from '../domain/snapshotExport.js';
import { SNAPSHOT_IMAGE_STORE, type SnapshotImageStore } from '../ports.js';

export interface SaveSnapshotImageInput {
  label: string;
  weekStart: string;
  content: Uint8Array;
}

export interface SaveSnapshotImageResult {
  /** Thư mục ngày, dd-mm-yyyy. */
  folder: string;
  fileName: string;
  /** Đường dẫn tương đối trong thư mục lưu ảnh: <folder>/<fileName>. */
  path: string;
}

export const SNAPSHOT_EXPORT_DISABLED = 'Máy chủ chưa bật thư mục lưu ảnh (SNAPSHOT_EXPORT_DIR)';
export const SNAPSHOT_FOLDER_UNAVAILABLE = 'Không ghi được ảnh vào thư mục máy chủ';

@Injectable()
export class SaveSnapshotImageService {
  private readonly logger = new Logger('SaveSnapshotImage');

  constructor(
    @Inject(SNAPSHOT_IMAGE_STORE) private readonly store: SnapshotImageStore | null,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: SaveSnapshotImageInput): Promise<SaveSnapshotImageResult> {
    const details: { field: string; message: string }[] = [];
    const label = input.label.trim();
    if (!isAcceptableLabel(label)) details.push({ field: 'label', message: 'Chỉ chữ, số, dấu cách, . _ -; 1 → 60 ký tự; không có ".."' });
    if (!isMonday(input.weekStart)) details.push({ field: 'weekStart', message: 'Phải là Thứ 2, dạng YYYY-MM-DD' });
    if (input.content.length > MAX_SNAPSHOT_BYTES) throw new PayloadTooLargeError('Ảnh vượt 8 MB');
    if (!isPng(input.content)) details.push({ field: 'file', message: 'Nội dung không phải ảnh PNG' });
    if (details.length > 0) throw new ValidationError('Dữ liệu ảnh không hợp lệ', details);

    if (!this.store) throw new ConflictError(SNAPSHOT_EXPORT_DISABLED);
    const folder = snapshotDayFolder(this.clock.today());
    try {
      const fileName = await this.store.save(folder, snapshotBaseName(label, input.weekStart), input.content);
      return { folder, fileName, path: `${folder}/${fileName}` };
    } catch (err) {
      // Không trả chi tiết (đường dẫn, mã lỗi hệ điều hành) cho client; log chỉ mã lỗi, không đường dẫn gốc.
      this.logger.warn(`Ghi ảnh lỗi: ${(err as NodeJS.ErrnoException).code ?? (err as Error).message}`);
      throw new FailedDependencyError(SNAPSHOT_FOLDER_UNAVAILABLE, 'FOLDER_UNAVAILABLE');
    }
  }
}
