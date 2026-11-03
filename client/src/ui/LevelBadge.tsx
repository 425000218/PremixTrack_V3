// Badge mức cảnh báo dùng chung (AC-ALL-06.10): luôn có nhãn chữ theo ngôn ngữ đang chọn VÀ biểu tượng SVG riêng từng mức. Bo 4px, không viên thuốc.
import { useI18n } from '../i18n';
import { LEVEL_ICON, LEVEL_STYLE, type Level } from './levelStyle';

export function LevelIcon({ level, className = 'size-3.5' }: { level: Level; className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className={`${className} shrink-0`} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      {LEVEL_ICON[level].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

export function LevelBadge({ level }: { level: Level }) {
  const { t } = useI18n();
  return (
    <span data-level={level} className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2 py-0.5 text-xs font-semibold ${LEVEL_STYLE[level]}`}>
      <LevelIcon level={level} />
      {t.position.level[level]}
    </span>
  );
}
