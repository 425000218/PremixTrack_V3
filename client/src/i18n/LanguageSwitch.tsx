// Nút VI/EN nhỏ gọn, đặt ở chân thanh bên/ngăn kéo (qua UtilityCluster, AC-LAY-06.1) và góc trên màn Đăng nhập (AC-ALL-04.2). `vertical` xếp dọc cho dải biểu tượng 80px. Hai nút bấm đổi, aria-pressed cho biết nút đang bật.
import { useI18n } from './I18nProvider';
import { LANGUAGES, type Language } from './storage';

export function LanguageSwitch({ onBar = false, vertical = false }: { onBar?: boolean; vertical?: boolean }) {
  const { language, setLanguage, t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t.common.language.group}
      className={`inline-flex overflow-hidden rounded border text-xs font-semibold ${vertical ? 'flex-col' : ''} ${onBar ? 'border-utility-bar-fg' : 'border-line-strong'}`}
    >
      {LANGUAGES.map((l: Language) => (
        <button
          key={l}
          type="button"
          lang={l}
          aria-label={t.common.language[l]}
          aria-pressed={language === l}
          onClick={() => setLanguage(l)}
          className={`px-2 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 max-md:min-h-10 max-md:min-w-10 ${
            onBar ? 'focus-visible:outline-utility-bar-fg' : 'focus-visible:outline-primary'
          } ${
            onBar
              ? language === l
                ? 'bg-utility-bar-fg text-utility-bar'
                : 'text-utility-bar-fg hover:underline'
              : language === l
                ? 'bg-primary text-primary-fg'
                : 'text-fg hover:bg-primary-tint'
          }`}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
