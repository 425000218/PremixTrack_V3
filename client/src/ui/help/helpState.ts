// Phần thuần của "Gợi ý tự ẩn" (UI-10, AC-ALL-07.22, .23): nhớ khối nào đang mở và chia câu giải thích thành từng dòng.
// Không import React để test chạy được ở server/tests/unit. Khóa localStorage: premixtrack_help:<khối>; chỉ lưu "1" (mở) hoặc "0" (đóng),
// không có dữ liệu cá nhân hay token. Thư mục ui/help/ là nơi duy nhất dùng họ khóa này (clientTokenStorage.test.ts).

export interface HelpStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const HELP_KEY_PREFIX = 'premixtrack_help';

export function helpKey(topic: string): string {
  return `${HELP_KEY_PREFIX}:${topic}`;
}

/** Đã mở lần trước không; chưa lưu, kho bị chặn hoặc giá trị lạ → đóng (mặc định ẩn). */
export function readHelpOpen(store: HelpStore | null, topic: string): boolean {
  if (!store) return false;
  const key = helpKey(topic);
  try {
    return store.getItem(key) === '1';
  } catch {
    return false;
  }
}

/** Ghi lựa chọn; lỗi ghi bị nuốt và trả false: khối vẫn đóng/mở được trong phiên. */
export function writeHelpOpen(store: HelpStore | null, topic: string, open: boolean): boolean {
  if (!store) return false;
  const key = helpKey(topic);
  try {
    store.setItem(key, open ? '1' : '0');
    return true;
  } catch {
    return false;
  }
}

/** localStorage của trình duyệt, hoặc null khi không có/bị chặn (chỉ truy cập thuộc tính cũng có thể ném lỗi). */
export function browserHelpStore(): HelpStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Mỗi câu một dòng. Chỉ cắt sau dấu . ! ? khi câu sau bắt đầu bằng chữ hoa hoặc dấu nháy, nên "t.", số thập phân hay dấu ";" giữ nguyên.
 * Không đổi chữ: nối các dòng bằng dấu cách ra đúng câu ban đầu.
 */
export function helpLines(text: string): string[] {
  return text
    .trim()
    .split(/(?<=[.!?])\s+(?=[\p{Lu}"“])/u)
    .filter((line) => line !== '');
}
