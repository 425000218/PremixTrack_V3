// Phân tích file Master Data (đọc + kiểm), dùng chung cho xem trước và ghi — như MasterDataAnalyzer, ImportAnalysis của FE.
// Bước ghi gọi lại hàm này trên file gửi lần hai: không tin kết quả xem trước (đặc tả 5.3).
// Kèm kiểm phạm vi: nạp Master ghi danh mục của MỌI nhà máy nên cần phạm vi ALL (plan TASK-B04 F7, G5).
import { ForbiddenError, ValidationError, type ErrorDetail } from '../../../common/errors.js';
import { factoryScope } from '../../auth/domain/AuthUser.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { validateMasterData } from '../domain/masterData.js';
import type { RowIssue } from '../domain/rowIssue.js';
import type { MasterDataFile, MasterDataFileReader } from '../ports.js';

export interface MasterDataAnalysis {
  fileName: string;
  file: MasterDataFile;
  /** Lỗi parser (thiếu sheet, cột, ô trống) + lỗi quy tắc (validateMasterData). Rỗng = ghi được. */
  errors: RowIssue[];
}

export const MASTER_SCOPE_REQUIRED = 'Nạp Master Data cần vai trò có phạm vi tất cả nhà máy';

/** Nạp (Master, bộ 5 file, Forecast) ghi dữ liệu của MỌI nhà máy nên cần phạm vi ALL; `subject` chỉ để đổi thông báo. */
export function requireAllFactoriesScope(user: SessionUser, subject = 'Master Data'): void {
  // factoryScope trả null khi phạm vi ALL; trả danh sách nhà máy khi ASSIGNED.
  if (factoryScope(toAuthUser(user)) !== null) throw new ForbiddenError(`Nạp ${subject} cần vai trò có phạm vi tất cả nhà máy`);
}

export function analyzeMasterData(reader: MasterDataFileReader, fileName: string, content: Uint8Array): MasterDataAnalysis {
  const file = reader.read(content);
  return { fileName, file, errors: [...file.issues, ...validateMasterData(file.data)] };
}

/** "Items · dòng 4 · UOM" — vị trí lỗi đọc được trong thông báo 400 (chép issueToDetail của FE). */
export function issueToDetail(issue: RowIssue): ErrorDetail {
  const where = [issue.sheet, issue.row !== undefined ? `dòng ${issue.row}` : null, issue.column ?? null].filter(Boolean).join(' · ');
  return { field: where, message: issue.message };
}

/** Có lỗi → 400 liệt kê từng lỗi, không ghi gì (cả file bị từ chối, như FE). */
export function assertNoErrors(analysis: MasterDataAnalysis): void {
  if (analysis.errors.length > 0) {
    throw new ValidationError(
      `File ${analysis.fileName} có ${analysis.errors.length} lỗi, chưa ghi gì`,
      analysis.errors.map(issueToDetail),
    );
  }
}

/** Số dòng lỗi khác nhau (một dòng có thể có nhiều lỗi; lỗi cấp sheet không tính dòng). */
export function countErrorRows(errors: RowIssue[]): number {
  return new Set(errors.filter((e) => e.row !== undefined).map((e) => `${e.sheet}|${e.row}`)).size;
}
