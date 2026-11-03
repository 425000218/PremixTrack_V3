// Nút ba trạng thái Theo máy / Sáng / Tối (AC-ALL-05.2), đặt cạnh nút VI/EN. aria-pressed cho biết nút đang chọn; tên truy cập theo ngôn ngữ đang chọn.
import { useI18n } from '../i18n';
import { useTheme } from './ThemeProvider';
import { THEME_CHOICES, type ThemeChoice } from './themeStorage';

const ICONS: Record<ThemeChoice, string> = { system: '◐', light: '☀', dark: '☾' };

export function ThemeToggle({ onBar = false }: { onBar?: boolean }) {
  const { choice, setChoice } = useTheme();
  const { t } = useI18n();
  return (
    <div role="group" aria-label={t.layout.theme.group} className={`inline-flex overflow-hidden rounded border text-xs font-semibold ${onBar ? 'border-utility-bar-fg' : 'border-slate-300 dark:border-slate-700'}`}>
      {THEME_CHOICES.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={t.layout.theme[c]}
          title={t.layout.theme[c]}
          aria-pressed={choice === c}
          onClick={() => setChoice(c)}
          className={`px-2 py-1.5 max-md:min-h-10 max-md:min-w-10 ${
            onBar
              ? choice === c
                ? 'bg-utility-bar-fg text-utility-bar'
                : 'text-utility-bar-fg hover:underline'
              : choice === c
                ? 'bg-sky-700 text-white'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <span aria-hidden="true">{ICONS[c]}</span>
        </button>
      ))}
    </div>
  );
}
