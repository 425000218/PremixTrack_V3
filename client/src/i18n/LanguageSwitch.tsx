// Nút ngôn ngữ gọn như bản FE: quả địa cầu + "VI (Tiếng Việt)" / "EN (English)", bấm đổi sang ngôn ngữ còn lại (AC-ALL-04.2, AC-LAY-06.1).
// Đặt ở chân thanh bên/ngăn kéo (qua UtilityCluster) và góc trên màn Đăng nhập. `compact` (dải biểu tượng 80px) chỉ còn biểu tượng và mã VI/EN.
// Tên ngôn ngữ trong nhãn luôn viết bằng chính ngôn ngữ đó (không dịch), tên truy cập (`aria-label`) theo ngôn ngữ đang chọn.
import { Globe } from 'lucide-react';
import { useI18n } from './I18nProvider';
import { LANGUAGES, type Language } from './storage';

const NATIVE_NAME: Record<Language, string> = { vi: 'Tiếng Việt', en: 'English' };

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, t } = useI18n();
  const next = LANGUAGES[(LANGUAGES.indexOf(language) + 1) % LANGUAGES.length];
  const label = t.common.language.switchTo(t.common.language[language], t.common.language[next]);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setLanguage(next)}
      className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded border border-line-strong bg-surface px-2.5 text-xs font-semibold text-fg hover:bg-primary-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:min-h-9"
    >
      <Globe aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4 shrink-0" />
      <span>{compact ? language.toUpperCase() : `${language.toUpperCase()} (${NATIVE_NAME[language]})`}</span>
    </button>
  );
}
