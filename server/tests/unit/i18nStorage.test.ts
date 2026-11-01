// Chọn và nhớ ngôn ngữ giao diện (US-ALL-04; AC-ALL-04.1, .3, .8): client/src/i18n/storage.ts là hàm thuần nhận "kho lưu" nên chạy được ở đây.
// Kiểm bằng trình duyệt thật (xóa localStorage, F5, đăng xuất rồi đăng nhập): Playwright MCP / trình duyệt tích hợp, ảnh ở docs/playwright-mcp.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// File nằm ở client/, ngoài rootDir của server: nạp lúc chạy (import tĩnh làm `tsc` báo TS6059), kiểu khai lại ngắn gọn bên dưới.
interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface StorageModule {
  LANGUAGE_STORAGE_KEY: string;
  DEFAULT_LANGUAGE: string;
  readLanguage(store: KeyValueStore | null): string;
  writeLanguage(store: KeyValueStore | null, language: 'vi' | 'en'): boolean;
  browserStore(): KeyValueStore | null;
}
const modulePath = path.resolve(__dirname, '../../../client/src/i18n/storage.ts');
const { LANGUAGE_STORAGE_KEY, DEFAULT_LANGUAGE, readLanguage, writeLanguage, browserStore } = (await import(
  /* @vite-ignore */ pathToFileURL(modulePath).href
)) as StorageModule;

/** Kho lưu giả bằng Map, đếm số lần ghi. */
function memoryStore(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

const THROWING: KeyValueStore = {
  getItem() {
    throw new Error('SecurityError: localStorage bị chặn');
  },
  setItem() {
    throw new Error('QuotaExceededError');
  },
};

describe('ngôn ngữ giao diện lưu ở trình duyệt', () => {
  it('AC-ALL-04.3: khóa duy nhất là premixtrack_language', () => {
    expect(LANGUAGE_STORAGE_KEY).toBe('premixtrack_language');
  });

  it('AC-ALL-04.1: chưa từng chọn (không có khóa) → vi', () => {
    expect(DEFAULT_LANGUAGE).toBe('vi');
    expect(readLanguage(memoryStore())).toBe('vi');
  });

  it('AC-ALL-04.3: đã chọn en hoặc vi thì đọc lại đúng', () => {
    expect(readLanguage(memoryStore({ [LANGUAGE_STORAGE_KEY]: 'en' }))).toBe('en');
    expect(readLanguage(memoryStore({ [LANGUAGE_STORAGE_KEY]: 'vi' }))).toBe('vi');
  });

  it.each(['', 'EN', 'fr', ' en', 'en ', 'null', '{"lang":"en"}', 'undefined'])('AC-ALL-04.3: giá trị hỏng %j → vi', (bad) => {
    expect(readLanguage(memoryStore({ [LANGUAGE_STORAGE_KEY]: bad }))).toBe('vi');
  });

  it('AC-ALL-04.3: ghi rồi đọc lại (tải lại trang, tab mới) vẫn là lựa chọn đó, chỉ ghi đúng một khóa', () => {
    const store = memoryStore();
    expect(writeLanguage(store, 'en')).toBe(true);
    expect(readLanguage(store)).toBe('en');
    expect([...store.data.keys()]).toEqual(['premixtrack_language']);
  });

  it('AC-ALL-04.8: kho ném lỗi khi đọc → vi, không văng lỗi ra ngoài', () => {
    expect(() => readLanguage(THROWING)).not.toThrow();
    expect(readLanguage(THROWING)).toBe('vi');
  });

  it('AC-ALL-04.8: kho ném lỗi khi ghi → bị nuốt, trả false (lựa chọn vẫn dùng được trong phiên)', () => {
    expect(() => writeLanguage(THROWING, 'en')).not.toThrow();
    expect(writeLanguage(THROWING, 'en')).toBe(false);
  });

  it('AC-ALL-04.8: không có kho (null) → vi, ghi trả false', () => {
    expect(readLanguage(null)).toBe('vi');
    expect(writeLanguage(null, 'en')).toBe(false);
  });

  it('AC-ALL-04.8: ngoài trình duyệt (không có window) browserStore() trả null chứ không ném lỗi', () => {
    expect(browserStore()).toBeNull();
  });
});

describe('ca biên bổ sung của kho ngôn ngữ', () => {
  it('AC-ALL-04.3: kho trả giá trị không phải chuỗi (lỗi kiểu) → vi', () => {
    const odd = { getItem: () => 5 as unknown as string, setItem: () => undefined };
    expect(readLanguage(odd)).toBe('vi');
  });

  it('AC-ALL-04.8: ghi thành công trả true và không đụng khóa khác', () => {
    const store = memoryStore({ khac: '1' });
    expect(writeLanguage(store, 'vi')).toBe(true);
    expect([...store.data.keys()].sort()).toEqual(['khac', 'premixtrack_language']);
  });
});
