// Nút VI/EN nhỏ gọn, đặt ở Header (AppLayout) và góc trên màn Đăng nhập (AC-ALL-04.2). Hai nút bấm đổi, aria-pressed cho biết nút đang bật.
import { useI18n } from './I18nProvider';
import { LANGUAGES, type Language } from './storage';

export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  return (
    <div role="group" aria-label={t.common.language.group} className="inline-flex overflow-hidden rounded border border-slate-300 text-xs font-semibold dark:border-slate-700">
      {LANGUAGES.map((l: Language) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-label={t.common.language[l]}
          aria-pressed={language === l}
          onClick={() => setLanguage(l)}
          className={`px-2 py-1.5 max-md:min-h-10 max-md:min-w-10 ${language === l ? 'bg-sky-600 text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
