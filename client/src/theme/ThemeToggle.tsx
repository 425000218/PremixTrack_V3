// Nút chủ đề: chỉ biểu tượng của chế độ đang chọn, bấm vòng Theo máy → Sáng → Tối → Theo máy (AC-ALL-05.2, AC-LAY-06.2, sửa 02/12/2026).
// Vẫn đủ ba chế độ; `aria-label` và `title` nói rõ chế độ hiện tại và chế độ kế tiếp.
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n';
import { UTILITY_BUTTON } from '../ui/styles';
import { useTheme } from './ThemeProvider';
import { THEME_CHOICES, type ThemeChoice } from './themeStorage';

const ICONS: Record<ThemeChoice, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

export function ThemeToggle() {
  const { choice, setChoice } = useTheme();
  const { t } = useI18n();
  const next = THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length];
  const label = t.layout.theme.switchTo(t.layout.theme[choice], t.layout.theme[next]);
  const Glyph = ICONS[choice];
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => setChoice(next)}
      className={UTILITY_BUTTON}
    >
      <Glyph aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-[18px] shrink-0" />
    </button>
  );
}
