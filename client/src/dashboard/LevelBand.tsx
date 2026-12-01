// Dải tỷ lệ mức của Bảng điều khiển (UI-2, AC-VIE-01.13; chủ dự án duyệt 30/11/2026): một thanh ngang chia theo số cặp từng mức, dưới là chú giải
// mỗi mức kèm biểu tượng, số cặp và %. Bấm một mục chú giải → Vị thế lọc đúng mức (như 5 ô mức trước đây). Thay cả 5 ô mức lẫn vòng "Cơ cấu mức cặp".
// Số cặp và % lấy nguyên từ server (`levelShares`, tổng % = 100, phần dư lớn nhất); độ dài đoạn = % đó qua `flex-grow`, giao diện không chia (G3).
// Màu đoạn là token có sẵn của brand.css, năm màu khác nhau (đỏ, hổ phách, lục, lam, xám); mức còn có biểu tượng + chữ ở chú giải nên không chỉ phân biệt
// bằng màu. Thanh có role="img" kèm aria-label tóm tắt.
import { Link } from 'react-router-dom';
import { LEVEL_CLASS, levelLabel, useDisplay } from '../position/positionUi';
import { SectionTitle } from '../layout/SectionTitle';
import { LevelIcon } from '../ui/LevelBadge';
import { CARD, FOCUS_RING } from '../ui/styles';
import type { AlertLevel } from '../position/positionApi';
import type { LevelShare } from './dashboardApi';

/** Màu đoạn của từng mức (cùng bộ màu với vạch dòng bảng Vị thế và chip thẻ mức): năm màu khác nhau để thanh đọc được. */
const SEGMENT: Record<AlertLevel, string> = {
  CRITICAL: 'bg-mr-critical-stripe',
  WARNING: 'bg-mr-warning-stripe',
  BALANCED: 'bg-success',
  OVERSTOCK: 'bg-mt-overstock-fg',
  NO_DEMAND: 'bg-line-strong',
};

export function LevelBand({ shares, total, levelTo }: { shares: LevelShare[]; total: number; levelTo: (level: AlertLevel) => string }) {
  const { t, fmt } = useDisplay();
  const d = t.dashboard;
  const b = d.band;
  const summary = shares.map((x) => `${levelLabel(t, x.level)} ${fmt.int(x.count)} (${x.percent}%)`).join(', ');
  return (
    <section data-testid="dashboard-band" aria-label={d.byLevelLabel} className={`${CARD} flex flex-col gap-2 px-4 py-3`}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <SectionTitle>{b.title(fmt.int(total), total)}</SectionTitle>
        <span className="text-xs text-fg-muted">{b.hint}</span>
      </div>
      <div role="img" aria-label={b.aria(fmt.int(total), summary)} className="flex h-2.5 gap-0.5 overflow-hidden rounded-chip bg-surface-muted">
        {shares
          .filter((x) => x.percent > 0)
          .map((x) => (
            <span key={x.level} data-level={x.level} className={`h-full ${SEGMENT[x.level]}`} style={{ flex: `${x.percent} 1 0%` }} />
          ))}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label={b.legend}>
        {shares.map((x) => (
          <li key={x.level}>
            <Link
              to={levelTo(x.level)}
              aria-label={d.levelAria(levelLabel(t, x.level), x.count)}
              className={`inline-flex items-center gap-1.5 rounded-control px-1 py-0.5 text-sm hover:bg-primary-tint max-md:min-h-10 ${FOCUS_RING}`}
            >
              <span data-level={x.level} className={`inline-flex size-5 shrink-0 items-center justify-center rounded-control ${LEVEL_CLASS[x.level]}`}>
                <LevelIcon level={x.level} className="size-3" />
              </span>
              <span>{levelLabel(t, x.level)}</span>
              <strong className="tabular-nums">{fmt.int(x.count)}</strong>
              <span className="tabular-nums text-fg-muted">{x.percent}%</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
