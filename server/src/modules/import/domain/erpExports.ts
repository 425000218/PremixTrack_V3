// B3 (AC-SUP-04.8, .10, .12, .13): quy tắc thuần cho bộ file lấy từ ERP giả lập (MOCK_SV). Không import hạ tầng, không đọc giờ hệ thống.
import { ValidationError } from '../../../common/errors.js';
import type { DailySetType } from './dailySet.js';

/** `type` trong hợp đồng MOCK_SV (GET /api/erp/v1/exports) → loại file nạp của V3. */
export const ERP_TYPE_TO_DAILY_SET: Readonly<Record<string, DailySetType>> = {
  ON_HAND: 'ONHAND',
  MOVEMENT: 'MOVEMENT',
  PO_PENDING: 'PO_PENDING',
  PO_RECEIPT: 'POR',
  TRANSFER_ORDER: 'TRANSFER',
};
export const ERP_TYPES: readonly string[] = Object.keys(ERP_TYPE_TO_DAILY_SET);
export type ErpType = string;

export interface ErpExportEntry {
  type: ErpType;
  fileName: string;
  size: number;
  sha256: string;
}

/** Một lời gọi tới ERP đã hoàn tất (AC-SUP-04.28). KHÔNG chứa header, khóa, thân phản hồi. */
export interface ErpCallRecord {
  method: 'GET';
  /** Đường dẫn đầy đủ kèm query, ví dụ /api/erp/v1/exports/file?date=2026-11-17&type=ON_HAND. */
  path: string;
  status: number;
  ms: number;
  size: number;
  /** Mã tương quan đã gửi ở header X-Request-Id (UUID, AC-SUP-04.40); ERP ghi cùng mã vào nhật ký của nó. */
  requestId: string;
  /** Chỉ lời gọi tải file. */
  sha256?: string;
}

/** Chi tiết kết nối trả kèm xem trước/ghi cho người có system-config.edit (AC-SUP-04.27, .28). */
export interface ErpConnection {
  sourceId: string;
  label: string;
  baseUrl: string;
  /** Nguồn có Cloudflare Access Service Token (cổng Zero Trust)? Chỉ cờ, KHÔNG có giá trị token (AC-SUP-04.36). */
  zeroTrust: boolean;
  calls: ErpCallRecord[];
}

/** Quyền xem chi tiết kết nối (Q-101: dùng mã có sẵn, không thêm system-config.view). */
export const ERP_CONNECTION_PERMISSION = 'system-config.edit';

export const ERP_MAX_FILE_BYTES = 20 * 1024 * 1024;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const SHA_RE = /^[0-9a-f]{64}$/;

/** Ngày xuất D (YYYY-MM-DD): đúng lịch, không ở tương lai (`today` truyền từ app, G9). */
export function validateErpDate(date: unknown, today: string): string {
  const fail = (message: string): never => {
    throw new ValidationError(message, [{ field: 'date', message }]);
  };
  if (typeof date !== 'string' || !DATE_RE.test(date)) return fail('Ngày xuất phải có dạng YYYY-MM-DD');
  const [, y, m, d] = DATE_RE.exec(date)!;
  const parsed = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)));
  if (parsed.getUTCFullYear() !== Number(y) || parsed.getUTCMonth() !== Number(m) - 1 || parsed.getUTCDate() !== Number(d)) {
    return fail('Ngày xuất không tồn tại');
  }
  if (date > today) return fail('Ngày xuất không được ở tương lai');
  return date;
}

/** Tên file ERP trả về: chỉ tên đơn (không có dấu gạch chéo, ký tự điều khiển mã < 32), đuôi .xlsx, không ký tự đường dẫn hay điều khiển (tên này vào lịch sử nạp và tên file lưu). */
export function isSafeErpFileName(name: string): boolean {
  return name.length > 0 && name.length <= 200 && /\.xlsx$/i.test(name) && ![...name].some((ch) => ch === '/' || ch === '\\' || ch.charCodeAt(0) < 32) && !name.includes('..');
}

export interface ErpListingCheck {
  /** Loại hợp lệ → mục (loại lạ bị bỏ qua). */
  byType: Map<ErpType, ErpExportEntry>;
  /** Lỗi không thể nạp (lặp loại, tên, kích thước, SHA-256 sai dạng): lỗi 502. Khác "thiếu loại" (BR-17), báo ở xem trước. */
  problems: string[];
}

/** AC-SUP-04.12: bỏ loại lạ; lặp loại, tên file không an toàn, SHA-256 sai dạng → lỗi. Thiếu loại KHÔNG là lỗi ở đây (AC-SUP-04.13). */
export function checkErpListing(list: readonly ErpExportEntry[]): ErpListingCheck {
  const byType = new Map<ErpType, ErpExportEntry>();
  const problems: string[] = [];
  for (const e of list) {
    if (!(e.type in ERP_TYPE_TO_DAILY_SET)) continue;
    if (byType.has(e.type)) {
      problems.push(`ERP trả lặp loại ${e.type}`);
      continue;
    }
    if (!isSafeErpFileName(e.fileName)) problems.push(`ERP trả tên file không hợp lệ ở loại ${e.type}`);
    else if (!SHA_RE.test(e.sha256)) problems.push(`ERP trả mã SHA-256 sai dạng ở loại ${e.type}`);
    else if (!Number.isInteger(e.size) || e.size < 0) problems.push(`ERP trả kích thước sai ở loại ${e.type}`);
    else byType.set(e.type, e);
  }
  return { byType, problems };
}

/** Q-094 (dùng chung cho thư mục B2, `allowedKeys` là khóa hợp lệ của nguồn): `checksums` của lần xem trước phải khớp bộ vừa tải về; trả danh sách loại lệch (rỗng = khớp). Thiếu hoặc sai dạng → 400. */
export function diffChecksums(expected: unknown, actual: ReadonlyMap<ErpType, string>, allowedKeys: readonly string[] = ERP_TYPES): ErpType[] {
  if (typeof expected !== 'object' || expected === null || Array.isArray(expected)) {
    throw new ValidationError('Thiếu checksums của bản xem trước', [{ field: 'checksums', message: 'Thiếu checksums của bản xem trước' }]);
  }
  const exp = expected as Record<string, unknown>;
  for (const [k, v] of Object.entries(exp)) {
    if (!allowedKeys.includes(k) || typeof v !== 'string' || !SHA_RE.test(v)) {
      throw new ValidationError('checksums sai dạng', [{ field: 'checksums', message: `Khóa ${k} không hợp lệ` }]);
    }
  }
  const types = new Set<ErpType>([...Object.keys(exp), ...actual.keys()]);
  return [...types].filter((t) => exp[t] !== actual.get(t)).sort();
}
