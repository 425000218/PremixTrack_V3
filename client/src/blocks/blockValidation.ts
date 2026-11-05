// Kiểm nhẹ ở giao diện cho hộp thoại Khóa hàng / Mở khóa (F06) và định dạng số trong thông báo của server. Hàm thuần, chữ qua `t`/`fmt`
// nên đúng ngôn ngữ đang chọn (không dùng thông báo native của trình duyệt). Luật thật (BR-28, BR-28a) vẫn do server kiểm.
import type { Messages } from '../i18n/dictionary';
import type { Formatters } from '../i18n/format';

export type BlockField = 'factoryId' | 'materialId' | 'kg' | 'startDate' | 'endDate';
export interface BlockFieldError {
  field: BlockField;
  text: string;
}

type BlockMessages = Messages['blocks'];

export function validateCreateBlock(v: { factoryId: string; materialId: string; kg: string; startDate: string }, b: BlockMessages): BlockFieldError | null {
  if (!v.factoryId) return { field: 'factoryId', text: b.create.needFactory };
  if (!v.materialId) return { field: 'materialId', text: b.create.needMaterial };
  if (v.kg.trim() === '') return { field: 'kg', text: b.create.needKg };
  const kg = Number(v.kg);
  if (!Number.isInteger(kg) || kg <= 0) return { field: 'kg', text: b.create.badKg };
  if (!v.startDate) return { field: 'startDate', text: b.create.needStartDate };
  return null;
}

export function validateReleaseBlock(v: { endDate: string }, startDate: string, b: BlockMessages): BlockFieldError | null {
  if (!v.endDate) return { field: 'endDate', text: b.release.needEndDate };
  if (v.endDate < startDate) return { field: 'endDate', text: b.release.endBeforeStart };
  return null;
}

/**
 * Thông báo vượt SOH do server trả có số kg viết trần (dạng "…: 4828 kg" ở cuối thông báo). Chữ giữ nguyên (AC-ALL-04.4), chỉ số kg
 * được định dạng lại theo `fmt` (4,828) cho khớp bảng. Thông báo không khớp mẫu thì trả nguyên văn.
 */
export function formatBlockServerMessage(text: string, fmt: Pick<Formatters, 'kg'>): string {
  return text.replace(/(:\s*)(\d+)(\s*kg)\s*$/, (_m, head: string, num: string, tail: string) => `${head}${fmt.kg(Number(num))}${tail}`);
}

/**
 * Giữ lỗi đang hiện chỉ khi ô đó VẪN không hợp lệ; ô đã sửa đúng thì xóa lỗi ngay (trả null). Trả đúng đối tượng cũ khi giữ để không kích hoạt lại focus.
 * `now` là kết quả kiểm lại toàn form với giá trị hiện tại.
 */
export function keepFieldError(shown: BlockFieldError | null, now: BlockFieldError | null): BlockFieldError | null {
  return shown && now && now.field === shown.field ? shown : null;
}
