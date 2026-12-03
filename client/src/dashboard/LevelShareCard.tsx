// Thẻ "Cơ cấu mức cặp" của Bảng điều khiển (AC-VIE-01.11; khôi phục 02/12/2026 khi chủ dự án chọn về bố cục trước UI-2, 2A): vòng tròn tổng số cặp ở giữa,
// chú giải mỗi mức gồm chấm màu, tên, số và %. Số cặp và % do server tính (levelShares, tổng % = 100); thẻ chỉ vẽ (G3). Vẽ bằng SVG, không dùng Recharts
// (chỉ tải ở trang Báo cáo, AC-RPT-00.11). Màu cung theo LEVEL_ARC, chấm theo LEVEL_DOT của ui/levelStyle.ts.
// Rê chuột / focus (AC-VIE-01.17, chủ dự án yêu cầu 03/12/2026, theo thẻ cùng tên của bản FE): rê cung hoặc mục chú giải, hay focus mục chú giải bằng bàn phím
// → cung đó dày lên, các cung khác mờ đi, mục chú giải được tô nền, hiện nhãn nhỏ "tên mức · số (%)" (ngay trên con trỏ theo chiều dọc khi rê cung, phía trên vòng khi từ chú giải; luôn giữa theo chiều ngang).
// Chuyển động theo --dur-fast, tắt khi giảm chuyển động. Bấm cung hoặc mục chú giải → Vị thế lọc đúng mức; bàn phím đi qua mục chú giải (cung không focus riêng).
import { useState, type MouseEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { levelLabel, useDisplay } from '../position/positionUi';
import { Card } from '../ui/Card';
import { LEVEL_ARC, LEVEL_DOT } from '../ui/levelStyle';
import { FOCUS_RING } from '../ui/styles';
import type { AlertLevel } from '../position/positionApi';
import type { LevelShare } from './dashboardApi';

/** Chu vi 100 đơn vị (r = 100 / 2π) để độ dài cung = % do server trả; chỉ là hình học, không phải số nghiệp vụ. */
const RADIUS = 15.9155;
/** Khe hở giữa hai cung kề nhau (đơn vị chu vi) để hai sắc xám liền nhau vẫn tách được; chỉ là hình học. */
const GAP = 0.8;

/** Mức đang trỏ tới; `y` = vị trí dọc của con trỏ trong khung vòng (không có khi đến từ chú giải hay bàn phím). Nhãn nổi luôn giữa theo chiều ngang để không bị mép thẻ cắt. */
interface Hover {
  level: AlertLevel;
  y?: number;
}

export function LevelShareCard({ shares, total, levelTo }: { shares: LevelShare[]; total: number; levelTo: (level: AlertLevel) => string }) {
  const { t, fmt } = useDisplay();
  const navigate = useNavigate();
  const [hover, setHover] = useState<Hover | null>(null);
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
  const tip = shares.find((x) => x.level === hover?.level);
  const point = (level: AlertLevel, e: MouseEvent<SVGCircleElement>) => {
    const box = e.currentTarget.ownerSVGElement!.getBoundingClientRect();
    setHover({ level, y: e.clientY - box.top });
  };
  return (
    <div data-testid="dashboard-share" className="h-full">
      <Card title={s.title} band className="flex h-full flex-col" bodyClassName="relative flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto p-3 max-lg:max-h-[30rem]">
        <p className="text-xs text-fg-muted">{s.subtitle}</p>
        <div className="relative mx-auto aspect-square w-full max-w-32 shrink-0">
          {/* overflow-visible: cung đang nổi dày hơn viền khung vẽ */}
          <svg viewBox="0 0 40 40" role="img" aria-label={s.aria(fmt.int(total), summary)} className="size-full overflow-visible">
            <circle cx="20" cy="20" r={RADIUS} fill="none" strokeWidth="5" className="stroke-surface-muted" />
            {arcs.map((a) => (
              <circle
                key={a.level}
                data-level={a.level}
                data-active={hover?.level === a.level || undefined}
                cx="20"
                cy="20"
                r={RADIUS}
                fill="none"
                strokeWidth={hover?.level === a.level ? 7 : 5}
                strokeDasharray={a.dash}
                strokeDashoffset={a.offset}
                onMouseMove={(e) => point(a.level, e)}
                onMouseLeave={() => setHover(null)}
                onClick={() => navigate(levelTo(a.level))}
                className={`cursor-pointer motion-safe:transition-[stroke-width,opacity] motion-safe:duration-(--dur-fast) ${hover && hover.level !== a.level ? 'opacity-40' : ''} ${LEVEL_ARC[a.level]}`}
              />
            ))}
          </svg>
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold tabular-nums">{fmt.int(total)}</span>
            <span className="text-xs text-fg-muted">{s.pairs(total)}</span>
          </div>
          {tip && (
            <div
              data-testid="share-tooltip"
              aria-hidden="true"
              className={`pointer-events-none absolute left-1/2 z-20 flex -translate-x-1/2 -translate-y-full items-center gap-1.5 whitespace-nowrap rounded-control border border-line bg-surface-raised px-2 py-1 text-xs shadow-card ${hover?.y === undefined ? 'top-0' : ''}`}
              style={hover?.y === undefined ? undefined : { top: hover.y - 8 }}
            >
              <span className={`size-2.5 shrink-0 rounded-pill ${LEVEL_DOT[tip.level]}`} />
              <span>{levelLabel(t, tip.level)}</span>
              <strong className="tabular-nums">{fmt.int(tip.count)}</strong>
              <span className="tabular-nums text-fg-muted">({tip.percent}%)</span>
            </div>
          )}
        </div>
        <ul className="flex flex-col" aria-label={s.legend}>
          {shares.map((x) => (
            <li key={x.level}>
              <Link
                to={levelTo(x.level)}
                title={levelLabel(t, x.level)}
                data-level={x.level}
                onMouseEnter={() => setHover({ level: x.level })}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover({ level: x.level })}
                onBlur={() => setHover(null)}
                className={`flex items-center gap-2 rounded-control px-1 py-0.5 text-sm max-md:min-h-10 ${hover?.level === x.level ? 'bg-primary-tint' : ''} ${FOCUS_RING}`}
              >
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-pill ${LEVEL_DOT[x.level]}`} />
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
