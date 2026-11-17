// Phần ghép nguồn file → luồng nạp bộ 5 file, dùng chung cho mọi nguồn "server tự lấy file" (ERP: B3; thư mục máy chủ: B2).
// Nguồn chỉ cung cấp file + SHA-256; xem trước và ghi vẫn là PreviewDailySetService / ImportDailySetService (không có đường ghi tắt).
import { ConflictError } from '../../../common/errors.js';
import { diffChecksums } from '../domain/erpExports.js';

/** Q-094: bộ file vừa đọc phải đúng bộ đã xem trước (khóa theo loại); lệch → 409, không ghi. Thiếu hoặc sai dạng `checksums` → 400. */
export function assertSameAsPreview(expected: unknown, actual: ReadonlyMap<string, string>, allowedKeys: readonly string[], label: string): void {
  const changed = diffChecksums(expected, actual, allowedKeys);
  if (changed.length > 0) throw new ConflictError(`Dữ liệu ${label} đã đổi so với bản xem trước (${changed.join(', ')}). Xem trước lại rồi ghi.`);
}
