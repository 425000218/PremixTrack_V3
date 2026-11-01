// Ngôn ngữ hiện hành cho code NGOÀI React (api/client.ts sinh chữ lỗi lúc gọi, không có hook). I18nProvider là nơi duy nhất ghi vào đây.
import { browserStore, readLanguage, type Language } from './storage';

let current: Language | null = null;

export function getCurrentLanguage(): Language {
  if (current === null) current = readLanguage(browserStore());
  return current;
}

export function setCurrentLanguage(language: Language): void {
  current = language;
}
