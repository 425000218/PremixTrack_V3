// Thẻ "Cơ cấu mức cặp" của Bảng điều khiển (AC-VIE-01.11; khôi phục 02/12/2026 khi chủ dự án chọn về bố cục trước UI-2, 2A): vòng tròn tổng số cặp ở giữa,
// chú giải mỗi mức kèm biểu tượng, số và %. Số cặp và % do server tính (levelShares, tổng % = 100); thẻ chỉ vẽ (G3). Vẽ bằng SVG, không dùng Recharts
// (chỉ tải ở trang Báo cáo, AC-RPT-00.11). Màu cung theo LEVEL_ARC của ui/levelStyle.ts (đỏ, vàng; ba mức trung tính là ba sắc xám đậm / vừa / nhạt).
// Mỗi mức còn có biểu tượng + chữ + số ở chú giải nên không phân biệt chỉ bằng màu; vòng có role="img" kèm aria-label tóm tắt. Bấm một mục → Vị thế lọc đúng mức.
import { Link } from 'react-router-dom';
import { LEVEL_CLASS, levelLabel, useDisplay } from '../position/positionUi';
import { Card } from '../ui/Card';
import { LevelIcon } from '../ui/LevelBadge';
import { LEVEL_ARC } from '../ui/levelStyle';
import { FOCUS_RING } from '../ui/styles';
import type { AlertLevel } from '../position/positionApi';
import type { LevelShare } from './dashboardApi';

/** Chu vi 100 đơn vị (r = 100 / 2π) để độ dài cung = % do server trả; chỉ là hình học, không phải số nghiệp vụ. */
const RADIUS = 15.9155;
/** Khe hở giữa hai cung kề nhau (đơn vị chu vi) để hai sắc xám liền nhau vẫn tách được; chỉ là hình học. */
const GAP = 0.8;

export function LevelShareCard({ shares, total, levelTo }: { shares: LevelShare[]; total: number; levelTo: (level: AlertLevel) => string }) {
  const { t, fmt } = useDisplay();
  const s = t.dashboard.share;
  const summary = shares.map((x) => `${levelLabel(t, x.level)} ${fmt.int(x.count)} (${x.percent}%)`).join(', ');
  const visible = shares.filter((x) => x.percent > 0);
  const gap = visible.length > 1 ? GAP : 0;
  let offset = 25; // bắt đầu ở 12 giờ, chạy theo chiều kim đồng hồ
  const arcs = visible.map((x) => {
    const len = Math.max(x.percent - gap, 0.01);
    const arc = { level: x.level, dash: `${len} ${100 - len}`, offset };
    offset -= x.percent;
    return arc;
  });
  return (
    <div data-testid="dashboard-share" className="h-full">
      <Card title={s.title} band className="flex h-full flex-col" bodyClassName="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 max-lg:max-h-[30rem]">
        <p className="text-xs text-fg-muted">{s.subtitle}</p>
        <div className="relative mx-auto aspect-square w-full max-w-32 shrink-0">
          <svg viewBox="0 0 40 40" role="img" aria-label={s.aria(fmt.int(total), summary)} className="size-full">
            <circle cx="20" cy="20" r={RADIUS} fill="none" strokeWidth="5" className="stroke-surface-muted" />
            {arcs.map((a) => (
              <circle key={a.level} data-level={a.level} cx="20" cy="20" r={RADIUS} fill="none" strokeWidth="5" strokeDasharray={a.dash} strokeDashoffset={a.offset} className={LEVEL_ARC[a.level]} />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold tabular-nums">{fmt.int(total)}</span>
            <span className="text-xs text-fg-muted">{s.pairs(total)}</span>
          </div>
        </div>
        <ul className="flex flex-col" aria-label={s.legend}>
          {shares.map((x) => (
            <li key={x.level}>
              <Link
                to={levelTo(x.level)}
                title={levelLabel(t, x.level)}
                className={`flex items-center gap-2 rounded-control px-1 py-0.5 text-sm hover:bg-primary-tint max-md:min-h-10 ${FOCUS_RING}`}
              >
                <span data-level={x.level} className={`inline-flex size-6 shrink-0 items-center justify-center rounded-control ${LEVEL_CLASS[x.level]}`}>
                  <LevelIcon level={x.level} className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1 truncate">{levelLabel(t, x.level)}</span>
                <span className="w-10 text-right font-semibold tabular-nums">{fmt.int(x.count)}</span>
                <span className="w-12 text-right tabular-nums text-fg-muted">{x.percent}%</span>
              </Link>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
