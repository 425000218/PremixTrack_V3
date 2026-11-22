// Badge mức cảnh báo dùng chung (AC-ALL-06.10): luôn có nhãn chữ theo ngôn ngữ đang chọn VÀ biểu tượng riêng từng mức (bộ lucide-react, AC-ALL-06.30). Bo `rounded-chip`, không viên thuốc.
import { CircleAlert, CircleArrowUp, CircleCheck, CircleMinus, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n';
import { LEVEL_BADGE, LEVEL_ICON, type Level } from './levelStyle';

const GLYPH: Record<string, LucideIcon> = { CircleAlert, TriangleAlert, CircleCheck, CircleArrowUp, CircleMinus };

export function LevelIcon({ level, className = 'size-3.5' }: { level: Level; className?: string }) {
  const Glyph = GLYPH[LEVEL_ICON[level][0]];
  return <Glyph aria-hidden="true" focusable="false" strokeWidth={2.2} className={`${className} shrink-0`} />;
}

/** `strong`: chữ rất đậm `font-extrabold` (Nguy cấp ở dòng bảng Vị thế, như FE, AC-POS-01.62). `compact`: thấp hơn (không đệm dọc, chữ 14 px, biểu tượng 12 px) để ô của bảng vẫn vừa hai dòng chữ (AC-POS-01.60). */
export function LevelBadge({ level, compact = false, strong = false }: { level: Level; compact?: boolean; strong?: boolean }) {
  const { t } = useI18n();
  return (
    <span data-level={level} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-chip border ${compact ? 'px-1.5 py-0 leading-[14px] [&_svg]:size-3' : 'px-2 py-0.5'} text-xs ${strong ? 'font-extrabold' : 'font-semibold'} ${LEVEL_BADGE[level]}`}>
      <LevelIcon level={level} />
      {t.position.level[level]}
    </span>
  );
}
