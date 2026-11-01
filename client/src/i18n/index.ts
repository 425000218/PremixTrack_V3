// Cửa vào của module i18n; từ điển gộp ở dictionary.ts. T2, T3 chỉ điền messages/<module>.ts, KHÔNG sửa index.ts, dictionary.ts, common.ts.
export { currentMessages, MESSAGES, type Messages } from './dictionary';
export { I18nProvider, useI18n } from './I18nProvider';
export { LanguageSwitch } from './LanguageSwitch';
export { createFormatters, NUMBER_LOCALE, type Formatters } from './format';
export { LANGUAGES, type Language } from './storage';
