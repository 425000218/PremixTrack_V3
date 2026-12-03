// Badge mức cảnh báo dùng chung (AC-ALL-06.10; sửa 03/12/2026: chủ dự án bỏ icon mức, chỉ chữ + màu): nhãn chữ theo ngôn ngữ đang chọn. Bo `rounded-chip`, không viên thuốc.
import { CircleAlert, CircleArrowUp, CircleCheck, CircleMinus, TriangleAlert, type LucideIcon } from 'lucide-react';
import { useI18n } from '../i18n';
import { LEVEL_BADGE, LEVEL_ICON, type Level } from './levelStyle';

const GLYPH: Record<string, LucideIcon> = { CircleAlert, TriangleAlert, CircleCheck, CircleArrowUp, CircleMinus };

/** Biểu tượng mức: CHỈ dùng ở ma trận của Bảng điều khiển (ô không có chữ mức) và chú giải của nó; nhãn mức có chữ không kèm icon (sửa 03/12/2026). */
export function LevelIcon({ level, className = 'size-3.5' }: { level: Level; className?: string }) {
  const Glyph = GLYPH[LEVEL_ICON[level][0]];
  return <Glyph aria-hidden="true" focusable="false" strokeWidth={2.2} className={`${className} shrink-0`} />;
}

/** `strong`: chữ rất đậm `font-extrabold` (Nguy cấp ở dòng bảng Vị thế, như FE, AC-POS-01.62). `compact`: thấp hơn (không đệm dọc, chữ 14 px) để ô của bảng vẫn vừa hai dòng chữ (AC-POS-01.60). */
export function LevelBadge({ level, compact = false, strong = false }: { level: Level; compact?: boolean; strong?: boolean }) {
  const { t } = useI18n();
  return (
    <span data-level={level} className={`inline-flex items-center whitespace-nowrap rounded-chip border ${compact ? 'px-1.5 py-0 leading-[14px]' : 'px-2 py-0.5'} text-xs ${strong ? 'font-extrabold' : 'font-semibold'} ${LEVEL_BADGE[level]}`}>
      {t.position.level[level]}
    </span>
  );
}
