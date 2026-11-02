// Cung cấp chế độ sáng/tối cho mọi màn hình (US-ALL-05). Chủ đề hiệu lực = lựa chọn, hoặc theo hệ điều hành khi "Theo máy" và đổi ngay khi máy đổi
// (AC-ALL-05.1, .2). Áp bằng lớp `dark` và color-scheme trên <html>; lớp đã được theme-init.js đặt sớm nên lần vẽ đầu không nháy (AC-ALL-05.3).
// Chỉ ghi localStorage khi người dùng đổi; kho bị chặn vẫn đổi được trong phiên (AC-ALL-05.4).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  browserStore,
  DARK_QUERY,
  readTheme,
  resolveTheme,
  systemPrefersDark,
  writeTheme,
  type EffectiveTheme,
  type ThemeChoice,
} from './themeStorage';

interface Theme {
  choice: ThemeChoice;
  effective: EffectiveTheme;
  setChoice(choice: ThemeChoice): void;
}

const ThemeContext = createContext<Theme | null>(null);

function matcher(): ((query: string) => MediaQueryList) | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia.bind(window) : null;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [choice, setChoiceState] = useState<ThemeChoice>(() => readTheme(browserStore()));
  const [prefersDark, setPrefersDark] = useState<boolean>(() => systemPrefersDark(matcher()));

  // Chỉ nghe thay đổi của máy khi đang ở "Theo máy".
  useEffect(() => {
    const match = matcher();
    if (choice !== 'system' || !match) return;
    let list: MediaQueryList;
    try {
      list = match(DARK_QUERY);
    } catch {
      return;
    }
    setPrefersDark(list.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersDark(e.matches);
    list.addEventListener('change', onChange);
    return () => list.removeEventListener('change', onChange);
  }, [choice]);

  const effective = resolveTheme(choice, prefersDark);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', effective === 'dark');
    root.style.colorScheme = effective;
  }, [effective]);

  const setChoice = useCallback((next: ThemeChoice) => {
    writeTheme(browserStore(), next);
    setChoiceState(next);
  }, []);

  const value = useMemo(() => ({ choice, effective, setChoice }), [choice, effective, setChoice]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): Theme {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
