// Chọn và nhớ ngôn ngữ giao diện (US-ALL-04, AC-ALL-04.1, .3, .8). Hàm THUẦN nhận "kho lưu" làm tham số, không chạm DOM,
// để test được ở server/tests/unit (client không có bộ chạy test riêng). Đây là nơi duy nhất (cùng client/src/theme/) được dùng localStorage
// và chỉ với khóa dưới đây (AC-ALL-04.7); giá trị là vi hoặc en, không phải token hay dữ liệu cá nhân.

export type Language = 'vi' | 'en';

export const LANGUAGES: readonly Language[] = ['vi', 'en'];
export const DEFAULT_LANGUAGE: Language = 'vi';
export const LANGUAGE_STORAGE_KEY = 'premixtrack_language';

/** Phần của Storage mà ta cần; localStorage thỏa mãn, test truyền bản giả. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isLanguage(value: unknown): value is Language {
  return value === 'vi' || value === 'en';
}

/** Đọc ngôn ngữ đã lưu; không có kho, không có khóa, giá trị hỏng hoặc kho ném lỗi → mặc định tiếng Việt. */
export function readLanguage(store: KeyValueStore | null): Language {
  if (!store) return DEFAULT_LANGUAGE;
  try {
    const saved = store.getItem(LANGUAGE_STORAGE_KEY);
    return isLanguage(saved) ? saved : DEFAULT_LANGUAGE;
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

/** Ghi ngôn ngữ; lỗi ghi (chế độ riêng tư, bị chặn) bị nuốt và trả false: lựa chọn vẫn có tác dụng trong phiên (AC-ALL-04.8). */
export function writeLanguage(store: KeyValueStore | null, language: Language): boolean {
  if (!store) return false;
  try {
    store.setItem(LANGUAGE_STORAGE_KEY, language);
    return true;
  } catch {
    return false;
  }
}

/** localStorage của trình duyệt, hoặc null khi không có/bị chặn (chỉ truy cập thuộc tính cũng có thể ném lỗi). */
export function browserStore(): KeyValueStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
