// Chọn và nhớ chế độ sáng/tối (US-ALL-05; AC-ALL-05.1, .3, .4): client/src/theme/themeStorage.ts là hàm thuần nhận "kho lưu" và "matchMedia" làm tham số.
// Kiểm bằng trình duyệt thật (F5 không nháy, giả lập máy tối/sáng, chặn localStorage): Playwright MCP, ảnh ở docs/playwright-mcp.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

// File nằm ở client/, ngoài rootDir của server: nạp lúc chạy (import tĩnh làm `tsc` báo TS6059), kiểu khai lại ngắn gọn bên dưới.
interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
type Choice = 'system' | 'light' | 'dark';
interface ThemeModule {
  THEME_STORAGE_KEY: string;
  DEFAULT_THEME: Choice;
  THEME_CHOICES: readonly Choice[];
  isThemeChoice(v: unknown): boolean;
  readTheme(store: KeyValueStore | null): Choice;
  writeTheme(store: KeyValueStore | null, choice: Choice): boolean;
  systemPrefersDark(match: ((q: string) => { matches: boolean }) | null): boolean;
  resolveTheme(choice: Choice, prefersDark: boolean): 'light' | 'dark';
  browserStore(): KeyValueStore | null;
}
const modulePath = path.resolve(__dirname, '../../../client/src/theme/themeStorage.ts');
const { THEME_STORAGE_KEY, DEFAULT_THEME, THEME_CHOICES, isThemeChoice, readTheme, writeTheme, systemPrefersDark, resolveTheme, browserStore } =
  (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as ThemeModule;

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

describe('AC-ALL-05.3, .5: khóa và ba giá trị', () => {
  it('khóa là premixtrack_theme, mặc định Theo máy, đúng ba lựa chọn', () => {
    expect(THEME_STORAGE_KEY).toBe('premixtrack_theme');
    expect(DEFAULT_THEME).toBe('system');
    expect([...THEME_CHOICES]).toEqual(['system', 'light', 'dark']);
  });

  it.each(['system', 'light', 'dark'])('%s hợp lệ', (v) => expect(isThemeChoice(v)).toBe(true));
  it.each(['', 'Dark', 'DARK', ' dark', 'auto', 'vi', 'true', null, undefined, 1, {}])('%j không hợp lệ', (v) => expect(isThemeChoice(v)).toBe(false));
});

describe('AC-ALL-05.4: đọc lựa chọn', () => {
  it('không có kho → Theo máy', () => expect(readTheme(null)).toBe('system'));
  it('không có khóa → Theo máy', () => expect(readTheme(memoryStore())).toBe('system'));
  it.each(['light', 'dark', 'system'] as const)('đọc đúng %s đã lưu', (v) => expect(readTheme(memoryStore({ [THEME_STORAGE_KEY]: v }))).toBe(v));
  it.each(['', 'blue', 'DARK', 'dark ', '1', 'null', '{"a":1}'])('giá trị hỏng %j → Theo máy', (v) =>
    expect(readTheme(memoryStore({ [THEME_STORAGE_KEY]: v }))).toBe('system'),
  );
  it('kho ném lỗi khi đọc → Theo máy, không ném ra ngoài', () => expect(readTheme(THROWING)).toBe('system'));
  it('chỉ đọc đúng khóa premixtrack_theme (không nhầm khóa ngôn ngữ)', () =>
    expect(readTheme(memoryStore({ premixtrack_language: 'dark' }))).toBe('system'));
});

describe('AC-ALL-05.2, .3, .4: ghi lựa chọn', () => {
  it('ghi rồi đọc lại đúng, vào đúng một khóa', () => {
    const store = memoryStore();
    expect(writeTheme(store, 'dark')).toBe(true);
    expect([...store.data.keys()]).toEqual(['premixtrack_theme']);
    expect(readTheme(store)).toBe('dark');
    expect(writeTheme(store, 'light')).toBe(true);
    expect(readTheme(store)).toBe('light');
  });
  it('không có kho → false, không ném', () => expect(writeTheme(null, 'dark')).toBe(false));
  it('kho ném lỗi khi ghi → false, không ném (lựa chọn vẫn có tác dụng trong phiên)', () => expect(writeTheme(THROWING, 'dark')).toBe(false));
  it('đọc không ghi: mở trang lần đầu không làm kho thay đổi', () => {
    const store = memoryStore();
    readTheme(store);
    expect(store.data.size).toBe(0);
  });
});

describe('AC-ALL-05.1: theo máy và đổi theo máy', () => {
  /** matchMedia giả: trạng thái đổi được, giống khi hệ điều hành đổi sáng/tối. */
  function fakeMatchMedia(initial: boolean) {
    const state = { dark: initial };
    return { state, match: (q: string) => ({ matches: q === '(prefers-color-scheme: dark)' && state.dark }) };
  }

  it('Theo máy: máy tối → tối, máy sáng → sáng, rồi đổi theo máy', () => {
    const mm = fakeMatchMedia(true);
    expect(resolveTheme('system', systemPrefersDark(mm.match))).toBe('dark');
    mm.state.dark = false;
    expect(resolveTheme('system', systemPrefersDark(mm.match))).toBe('light');
    mm.state.dark = true;
    expect(resolveTheme('system', systemPrefersDark(mm.match))).toBe('dark');
  });

  it('Sáng/Tối ghi đè máy ở cả hai chiều', () => {
    for (const machineDark of [true, false]) {
      expect(resolveTheme('light', machineDark)).toBe('light');
      expect(resolveTheme('dark', machineDark)).toBe('dark');
    }
  });

  it('không có matchMedia hoặc matchMedia ném lỗi → coi như sáng', () => {
    expect(systemPrefersDark(null)).toBe(false);
    expect(
      systemPrefersDark(() => {
        throw new Error('x');
      }),
    ).toBe(false);
  });
});

describe('browserStore', () => {
  it('trong Node (không có window) → null, không ném', () => expect(browserStore()).toBeNull());
});
