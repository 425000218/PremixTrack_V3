// Chọn và nhớ chế độ sáng/tối (US-ALL-05; AC-ALL-05.1, .3, .4). Hàm THUẦN nhận "kho lưu" và "matchMedia" làm tham số, không chạm DOM,
// để test được ở server/tests/unit. Cùng client/src/i18n/ đây là nơi duy nhất dùng localStorage, chỉ với khóa dưới đây (AC-ALL-05.5);
// client/public/theme-init.js đọc cùng khóa để đặt chủ đề trước khi giao diện vẽ (test so hai khóa phải bằng nhau).

export type ThemeChoice = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';

export const THEME_CHOICES: readonly ThemeChoice[] = ['system', 'light', 'dark'];
export const DEFAULT_THEME: ThemeChoice = 'system';
export const THEME_STORAGE_KEY = 'premixtrack_theme';
export const DARK_QUERY = '(prefers-color-scheme: dark)';

/** Phần của Storage mà ta cần; localStorage thỏa mãn, test truyền bản giả. */
export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'system' || value === 'light' || value === 'dark';
}

/** Đọc lựa chọn đã lưu; không có kho, không có khóa, giá trị hỏng hoặc kho ném lỗi → Theo máy (AC-ALL-05.4). */
export function readTheme(store: KeyValueStore | null): ThemeChoice {
  if (!store) return DEFAULT_THEME;
  try {
    const saved = store.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

/** Ghi lựa chọn (chỉ gọi khi người dùng đổi); lỗi ghi bị nuốt và trả false: lựa chọn vẫn có tác dụng trong phiên. */
export function writeTheme(store: KeyValueStore | null, choice: ThemeChoice): boolean {
  if (!store) return false;
  try {
    store.setItem(THEME_STORAGE_KEY, choice);
    return true;
  } catch {
    return false;
  }
}

/** Máy đang ở chế độ tối không? Không có matchMedia (hoặc ném lỗi) → sáng. */
export function systemPrefersDark(match: ((query: string) => { matches: boolean }) | null): boolean {
  try {
    return match ? match(DARK_QUERY).matches : false;
  } catch {
    return false;
  }
}

/** Chủ đề hiệu lực: Sáng/Tối theo lựa chọn, Theo máy thì theo hệ điều hành. */
export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): EffectiveTheme {
  if (choice === 'light') return 'light';
  if (choice === 'dark') return 'dark';
  return prefersDark ? 'dark' : 'light';
}

/** localStorage của trình duyệt, hoặc null khi không có/bị chặn (chỉ truy cập thuộc tính cũng có thể ném lỗi). */
export function browserStore(): KeyValueStore | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}
