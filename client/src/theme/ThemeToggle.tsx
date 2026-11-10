// Nút ba trạng thái Theo máy / Sáng / Tối (AC-ALL-05.2), đặt cạnh nút VI/EN ở chân thanh bên/ngăn kéo (AC-LAY-06.1); `vertical` xếp dọc cho dải biểu tượng 80px. aria-pressed cho biết nút đang chọn; tên truy cập theo ngôn ngữ đang chọn.
import { useI18n } from '../i18n';
import { useTheme } from './ThemeProvider';
import { THEME_CHOICES, type ThemeChoice } from './themeStorage';

const ICONS: Record<ThemeChoice, string> = { system: '◐', light: '☀', dark: '☾' };

export function ThemeToggle({ onBar = false, vertical = false }: { onBar?: boolean; vertical?: boolean }) {
  const { choice, setChoice } = useTheme();
  const { t } = useI18n();
  return (
    <div
      role="group"
      aria-label={t.layout.theme.group}
      className={`inline-flex overflow-hidden rounded border text-xs font-semibold ${vertical ? 'flex-col' : ''} ${onBar ? 'border-utility-bar-fg' : 'border-line-strong'}`}
    >
      {THEME_CHOICES.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={t.layout.theme[c]}
          title={t.layout.theme[c]}
          aria-pressed={choice === c}
          onClick={() => setChoice(c)}
          className={`px-2 py-1.5 focus-visible:outline-2 focus-visible:-outline-offset-2 max-md:min-h-10 max-md:min-w-10 ${
            onBar ? 'focus-visible:outline-utility-bar-fg' : 'focus-visible:outline-primary'
          } ${
            onBar
              ? choice === c
                ? 'bg-utility-bar-fg text-utility-bar'
                : 'text-utility-bar-fg hover:underline'
              : choice === c
                ? 'bg-primary text-primary-fg'
                : 'text-fg hover:bg-primary-tint'
          }`}
        >
          <span aria-hidden="true">{ICONS[c]}</span>
        </button>
      ))}
    </div>
  );
}
