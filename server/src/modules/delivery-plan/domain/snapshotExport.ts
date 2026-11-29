// Quy tắc đặt tên khi lưu ảnh "Chụp lịch" vào thư mục máy chủ (US-DEL-02, AC-DEL-02.11; theo snapshotExport.ts của bản FE, TASK-050).
// Hàm thuần: không đọc đồng hồ ("hôm nay" là tham số), không đụng đĩa. Khác FE:
//  - tên ảnh giống tên khi tải về ở trình duyệt (client/src/delivery-plans/snapshotGroups.ts): lich-giao-<nhãn>-<yyyyMMdd của Thứ 2>;
//  - nhãn chỉ giữ A-Z a-z 0-9 . _ - (bỏ dấu tiếng Việt) thay vì chỉ bỏ ký tự cấm, nên tên file không thể chứa / \ .. hay ký tự điều khiển.
// Thư mục con theo ngày lưu dd-mm-yyyy (như FE), dựng từ "hôm nay" của máy chủ, không từ dữ liệu người dùng.

/** 8 byte đầu của mọi file PNG. */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** Cỡ ảnh tối đa (như FE): ảnh canvas 2x của một tuần nhiều chuyến cỡ vài trăm KB. */
export const MAX_SNAPSHOT_BYTES = 8 * 1024 * 1024;

export function isPng(content: Uint8Array): boolean {
  return content.length > PNG_SIGNATURE.length && PNG_SIGNATURE.every((b, i) => content[i] === b);
}

/** Nhãn người gửi được phép: chữ (mọi ngôn ngữ), số, dấu cách, . _ -; 1 → 60 ký tự; không có "..". Sai → 400 (không tự sửa nhãn độc hại). */
export function isAcceptableLabel(label: string): boolean {
  return /^[\p{L}\p{N} ._-]{1,60}$/u.test(label) && !label.includes('..') && label.trim() !== '';
}

/** Làm sạch phần tên: bỏ dấu, ký tự ngoài A-Z a-z 0-9 . _ - thành _, không dấu chấm đầu, tối đa 60 ký tự (cùng thuật toán fileSafe của client). */
export function fileSafe(label: string): string {
  const plain = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0111/g, 'd')
    .replace(/\u0110/g, 'D');
  const safe = plain.replace(/[^A-Za-z0-9._-]/g, '_').replace(/^\.+/, '_').slice(0, 60);
  return safe || '_';
}

/** Tên gốc (chưa có đuôi .png, chưa có -2): lich-giao-<nhãn sạch>-<yyyyMMdd của Thứ 2>. */
export const snapshotBaseName = (label: string, weekStart: string) => `lich-giao-${fileSafe(label)}-${weekStart.split('-').join('')}`;

/** Thư mục ngày lưu: YYYY-MM-DD → dd-mm-yyyy (như FE). */
export const snapshotDayFolder = (today: string) => today.split('-').reverse().join('-');
