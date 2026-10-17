// Dữ liệu đã có của một tài khoản (D3, đặc tả 3.3; plan TASK-B02 D1): nhãn từng loại và chi tiết lỗi 409 khi xóa.
// Mã loại do usp_User_Delete trả; mã lạ vẫn hiện (dùng chính mã làm nhãn) để không giấu dữ liệu. Hàm thuần.
import type { ErrorDetail } from '../../../common/errors.js';

export const USER_DATA_KIND_LABELS: Readonly<Record<string, string>> = {
  IMPORT_BATCH: 'Lần nạp file',
  SYSTEM_CONFIG: 'Cấu hình chung',
  THRESHOLD: 'Ngưỡng theo cặp',
  BLOCK_CREATED: 'Khóa tồn',
  BLOCK_RELEASED: 'Mở khóa tồn',
  DELIVERY_PLAN: 'Kế hoạch giao',
  PURCHASE_REQUEST: 'Đề nghị mua',
  DEMAND_OVERRIDE: 'Nhu cầu sửa tay',
  ROLE: 'Vai trò (người sửa cuối)',
  AUDIT_LOG: 'Nhật ký thao tác',
};

/** Mỗi loại có dữ liệu một dòng chi tiết: field = mã loại, message = "<nhãn>: <số> dòng". Bỏ loại có 0 dòng. */
export function dataUsageDetails(rows: readonly { kind: string; count: number }[]): ErrorDetail[] {
  return rows
    .filter((r) => r.count > 0)
    .map((r) => ({ field: r.kind, message: `${USER_DATA_KIND_LABELS[r.kind] ?? r.kind}: ${r.count} dòng` }));
}

export function dataUsageMessage(username: string): string {
  return `Tài khoản "${username}" đã có dữ liệu nên không xóa được; hãy khóa tài khoản thay vì xóa`;
}
