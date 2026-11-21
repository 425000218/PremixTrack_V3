// Nút chủ đề gọn như bản FE: một nút hiện biểu tượng + tên chế độ đang chọn, bấm vòng Theo máy → Sáng → Tối → Theo máy (AC-ALL-05.2, AC-LAY-06.1).
// Vẫn đủ ba chế độ như trước (không bỏ "Theo máy"); tên truy cập nói rõ chế độ hiện tại và chế độ kế tiếp. `compact` (dải biểu tượng 80px) chỉ còn biểu tượng.
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n';
import { useTheme } from './ThemeProvider';
import { THEME_CHOICES, type ThemeChoice } from './themeStorage';

const ICONS: Record<ThemeChoice, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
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
      className="inline-flex min-h-10 min-w-10 items-center justify-center gap-1.5 whitespace-nowrap rounded border border-line-strong bg-surface px-2.5 text-xs font-semibold text-fg hover:bg-primary-tint focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:min-h-9"
    >
      <Glyph aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4 shrink-0" />
      {!compact && <span>{t.layout.theme[choice]}</span>}
    </button>
  );
}
