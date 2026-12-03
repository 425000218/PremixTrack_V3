// Chọn ngôn ngữ (AC-ALL-04.2, AC-ALL-07.27): công tắc hai nấc VI | EN; `compact` (dải biểu tượng): một nút hiện mã đang chọn, bấm đổi sang
// ngôn ngữ còn lại. Tên đầy đủ của ngôn ngữ nằm ở `title` (và `aria-label` của nút gọn), theo ngôn ngữ đang chọn.
import { SEGMENT, SEGMENT_COMPACT, SEGMENT_GROUP } from '../ui/styles';
import { useI18n } from './I18nProvider';
import { LANGUAGES } from './storage';

export function LanguageSwitch({ compact = false }: { compact?: boolean }) {
  const { language, setLanguage, t } = useI18n();
  if (compact) {
    const next = LANGUAGES[(LANGUAGES.indexOf(language) + 1) % LANGUAGES.length];
    const label = t.common.language.switchTo(t.common.language[language], t.common.language[next]);
    return (
      <button type="button" aria-label={label} title={label} onClick={() => setLanguage(next)} className={SEGMENT_COMPACT}>
        {language.toUpperCase()}
      </button>
    );
  }
  return (
    <div role="group" aria-label={t.common.language.group} className={SEGMENT_GROUP}>
      {LANGUAGES.map((value) => (
        <button key={value} type="button" aria-pressed={value === language} title={t.common.language[value]} onClick={() => setLanguage(value)} className={SEGMENT}>
          {value.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
