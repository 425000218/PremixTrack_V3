// Cung cấp ngôn ngữ, chữ `t` và bộ định dạng `fmt` cho mọi màn hình (US-ALL-04). Đổi ngôn ngữ cập nhật ngay không tải lại trang,
// đặt <html lang> và document.title, rồi nhớ ở localStorage (AC-ALL-04.2, .3). Kho bị chặn: vẫn đổi được trong phiên (AC-ALL-04.8).
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { MESSAGES, type Messages } from './dictionary';
import { getCurrentLanguage, setCurrentLanguage } from './current';
import { createFormatters, type Formatters } from './format';
import { browserStore, writeLanguage, type Language } from './storage';

interface I18n {
  language: Language;
  setLanguage(language: Language): void;
  t: Messages;
  fmt: Formatters;
}

const I18nContext = createContext<I18n | null>(null);

/** Định dạng không phụ thuộc ngôn ngữ (một quy ước cho cả hai) nên dựng một lần. */
const FORMATTERS = createFormatters();

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(getCurrentLanguage);

  // Cập nhật bản "hiện hành" ngay khi đổi (không đợi effect) để chữ lỗi do api/client.ts sinh ra luôn đúng ngôn ngữ.
  const setLanguage = useCallback((next: Language) => {
    setCurrentLanguage(next);
    writeLanguage(browserStore(), next);
    setLanguageState(next);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = MESSAGES[language].common.pageTitle;
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage, t: MESSAGES[language], fmt: FORMATTERS }), [language, setLanguage]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18n {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n phải nằm trong I18nProvider');
  return ctx;
}
