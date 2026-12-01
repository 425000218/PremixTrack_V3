// Nút ngôn ngữ: quả địa cầu + mã "VI" / "EN", bấm đổi sang ngôn ngữ còn lại (AC-ALL-04.2, AC-LAY-06.2, sửa 02/12/2026).
// Đặt ở chân thanh bên/ngăn kéo (qua UtilityCluster) và góc trên màn Đăng nhập. Tên đầy đủ của ngôn ngữ nằm ở `aria-label` và `title`,
// theo ngôn ngữ đang chọn.
import { Globe } from 'lucide-react';
import { UTILITY_BUTTON } from '../ui/styles';
import { useI18n } from './I18nProvider';
import { LANGUAGES } from './storage';

export function LanguageSwitch() {
  const { language, setLanguage, t } = useI18n();
  const next = LANGUAGES[(LANGUAGES.indexOf(language) + 1) % LANGUAGES.length];
  const label = t.common.language.switchTo(t.common.language[language], t.common.language[next]);
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setLanguage(next)}
      className={UTILITY_BUTTON}
    >
      <Globe aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4 shrink-0" />
      <span>{language.toUpperCase()}</span>
    </button>
  );
}
