// Thẻ "Cặp cần xử lý ngay" của Bảng điều khiển (AC-VIE-01.10): các cặp Nguy cấp và Cảnh báo, DOI tăng dần. Danh sách (lọc mức, xếp, cắt N dòng)
// do server tính ở domain/urgentPairs.ts; thẻ chỉ vẽ lại, không lọc, không xếp, không tính (G3). Bấm dòng → Vị thế mở chi tiết cặp (`?open=`).
import { Link } from 'react-router-dom';
import { positionOpenPath } from '../position/pairLinks';
import { flagChipClass, flagLabel, INFO_FLAGS, LEVEL_CLASS, levelLabel, useDisplay } from '../position/positionUi';
import { Card } from '../ui/Card';
import { LevelIcon } from '../ui/LevelBadge';
import { FOCUS_RING } from '../ui/styles';
import type { UrgentPairs } from './dashboardApi';

/** Số chip cờ tối đa mỗi dòng; cờ thừa gộp thành "+N" (title liệt kê), để dòng không cao thêm. */
const MAX_FLAG_CHIPS = 2;

export function UrgentPairsCard({ urgent, snapshotDate, viewAllTo }: { urgent: UrgentPairs; snapshotDate: string | null; viewAllTo: string }) {
  const { t, fmt, doi } = useDisplay();
  const u = t.dashboard.urgent;
  return (
    <div data-testid="dashboard-urgent" className="h-full">
      <Card
        title={u.title}
        band
        className="flex h-full flex-col"
        bodyClassName="flex min-h-0 flex-1 flex-col"
        actions={
          <span className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            {(['CRITICAL', 'WARNING'] as const).map((level) => (
              <span key={level} data-level={level} className={`inline-flex items-center gap-1 rounded-chip px-2 py-0.5 ${LEVEL_CLASS[level]}`}>
                <LevelIcon level={level} />
                {levelLabel(t, level)} {fmt.int(urgent.byLevel[level])}
              </span>
            ))}
          </span>
        }
      >
        {urgent.items.length === 0 ? (
          <p className="p-4 text-sm text-fg-muted">{u.empty}</p>
        ) : (
          <ul className="min-h-0 flex-1 divide-y divide-line overflow-y-auto px-2 max-lg:max-h-[26rem]" aria-label={u.title}>
            {urgent.items.map((p) => {
              const problems = p.dataWarnings.filter((w) => !INFO_FLAGS.includes(w));
              const shown = problems.slice(0, MAX_FLAG_CHIPS);
              const hidden = problems.slice(MAX_FLAG_CHIPS);
              return (
                <li key={`${p.factoryId}-${p.materialId}`}>
                  {/* Lưới 4 cột: biểu tượng | nhà máy | mã + tên NL | DOI. Cờ nằm HÀNG DƯỚI, dưới cột mã + tên, nên không bao giờ đè lên chữ ở bất kỳ bề rộng nào. */}
                  <Link
                    to={positionOpenPath(snapshotDate, p.factoryId, p.materialId)}
                    data-level={p.level}
                    aria-label={u.rowAria(p.materialCode, p.factoryCode, levelLabel(t, p.level), doi(p.doi))}
                    className={`grid grid-cols-[2rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-control px-2 py-2 text-sm hover:bg-primary-tint max-md:min-h-10 ${FOCUS_RING}`}
                  >
                    <span className={`inline-flex size-8 shrink-0 items-center justify-center rounded-control ${LEVEL_CLASS[p.level]}`} title={levelLabel(t, p.level)}>
                      <LevelIcon level={p.level} className="size-4" />
                    </span>
                    <span className="rounded-chip border border-line bg-surface-muted px-1.5 py-0.5 text-xs">{p.factoryCode}</span>
                    <span className="min-w-0">
                      <span className="font-medium">{p.materialCode}</span>
                      <span className="block truncate text-xs text-fg-muted" title={p.materialName}>
                        {p.materialName}
                      </span>
                    </span>
                    <span className="text-right font-semibold tabular-nums">
                      <span className="text-xs font-normal text-fg-muted">{u.doi} </span>
                      {doi(p.doi)}
                    </span>
                    {shown.length > 0 && (
                      <span className="col-start-3 col-end-5 flex min-w-0 flex-wrap items-center gap-1">
                        {shown.map((f) => (
                          <span key={f} title={flagLabel(t, f)} className={`max-w-full truncate rounded-chip px-1.5 text-xs ${flagChipClass(f)}`}>
                            {flagLabel(t, f)}
                          </span>
                        ))}
                        {hidden.length > 0 && (
                          <span title={hidden.map((f) => flagLabel(t, f)).join(', ')} className="whitespace-nowrap rounded-chip border border-line-strong px-1.5 text-xs text-fg-muted">
                            +{hidden.length}
                          </span>
                        )}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2 text-xs text-fg-muted">
          <span>{urgent.total > urgent.items.length ? u.showing(urgent.items.length, urgent.total) : u.total(urgent.total)}</span>
          <Link to={viewAllTo} className={`rounded-control text-sm font-medium text-primary hover:underline max-md:min-h-10 max-md:content-center ${FOCUS_RING}`}>
            {u.viewAll}
          </Link>
        </div>
      </Card>
    </div>
  );
}
