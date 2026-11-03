// Nút VI/EN nhỏ gọn, đặt ở Header (AppLayout) và góc trên màn Đăng nhập (AC-ALL-04.2). Hai nút bấm đổi, aria-pressed cho biết nút đang bật.
import { useI18n } from './I18nProvider';
import { LANGUAGES, type Language } from './storage';

export function LanguageSwitch({ onBar = false }: { onBar?: boolean }) {
  const { language, setLanguage, t } = useI18n();
  return (
    <div role="group" aria-label={t.common.language.group} className={`inline-flex overflow-hidden rounded border text-xs font-semibold ${onBar ? 'border-utility-bar-fg' : 'border-slate-300 dark:border-slate-700'}`}>
      {LANGUAGES.map((l: Language) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-label={t.common.language[l]}
          aria-pressed={language === l}
          onClick={() => setLanguage(l)}
          className={`px-2 py-1.5 max-md:min-h-10 max-md:min-w-10 ${
            onBar
              ? language === l
                ? 'bg-utility-bar-fg text-utility-bar'
                : 'text-utility-bar-fg hover:underline'
              : language === l
                ? 'bg-sky-700 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
