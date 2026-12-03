// Chọn chủ đề (AC-ALL-05.2, AC-ALL-07.27): công tắc ba nấc Sáng | Tối | Theo máy, thấy ngay đang chọn gì. `compact` (dải biểu tượng):
// một nút chỉ hiện chế độ đang chọn, bấm vòng Theo máy → Sáng → Tối.
import { Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n';
import { SEGMENT, SEGMENT_COMPACT, SEGMENT_GROUP } from '../ui/styles';
import { useTheme } from './ThemeProvider';
import { THEME_CHOICES, type ThemeChoice } from './themeStorage';

const ICONS: Record<ThemeChoice, LucideIcon> = { system: Monitor, light: Sun, dark: Moon };
const SEGMENTS: readonly ThemeChoice[] = ['light', 'dark', 'system'];

function Glyph({ choice }: { choice: ThemeChoice }) {
  const Icon = ICONS[choice];
  return <Icon aria-hidden="true" focusable="false" strokeWidth={1.8} className="size-4 shrink-0" />;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { choice, setChoice } = useTheme();
  const { t } = useI18n();
  if (compact) {
    const next = THEME_CHOICES[(THEME_CHOICES.indexOf(choice) + 1) % THEME_CHOICES.length];
    const label = t.layout.theme.switchTo(t.layout.theme[choice], t.layout.theme[next]);
    return (
      <button type="button" aria-label={label} title={label} onClick={() => setChoice(next)} className={SEGMENT_COMPACT}>
        <Glyph choice={choice} />
      </button>
    );
  }
  return (
    <div role="group" aria-label={t.layout.theme.group} className={SEGMENT_GROUP}>
      {SEGMENTS.map((value) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === choice}
          aria-label={t.layout.theme[value]}
          title={t.layout.theme[value]}
          onClick={() => setChoice(value)}
          className={SEGMENT}
        >
          <Glyph choice={value} />
        </button>
      ))}
    </div>
  );
}
