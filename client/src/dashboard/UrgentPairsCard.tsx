// Thẻ "Cặp cần xử lý ngay" của Bảng điều khiển (AC-VIE-01.10; UI-2 bảng gọn, chủ dự án duyệt 30/11/2026): các cặp Nguy cấp và Cảnh báo, DOI tăng dần.
// Danh sách (lọc mức, xếp, cắt N dòng) do server tính ở domain/urgentPairs.ts; thẻ chỉ vẽ lại, không lọc, không xếp, không tính (G3).
// Bảng gọn: mỗi cặp một hàng (chip mức | nhà máy | mã + tên NL, cờ dưới tên | DOI); hàng Nguy cấp, Cảnh báo tô nền như bảng Vị thế (LEVEL_ROW; ba mức trung tính không tô).
// Cả hàng bấm được: liên kết ở ô nguyên liệu phủ toàn hàng (`after:absolute after:inset-0`, hàng `relative`) → Vị thế mở chi tiết cặp (`?open=`).
// Cột "Ngày hết hàng" của bản nháp chưa làm: API `urgentPairs` không trả ngày hết hàng, giao diện không tự cộng ngày chốt + DOI (G3), xem mô tả PR UI-2.
import { Link } from 'react-router-dom';
import { positionOpenPath } from '../position/pairLinks';
import { flagChipClass, flagLabel, INFO_FLAGS, levelLabel, useDisplay } from '../position/positionUi';
import { Card } from '../ui/Card';
import { LevelIcon } from '../ui/LevelBadge';
import { LEVEL_BADGE, LEVEL_ROW } from '../ui/levelStyle';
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
        className="flex h-full flex-col"
        bodyClassName="flex min-h-0 flex-1 flex-col pt-2"
        actions={
          <span className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            {(['CRITICAL', 'WARNING'] as const).map((level) => (
              <span key={level} data-level={level} className={`inline-flex items-center gap-1 rounded-chip border px-2 py-0.5 ${LEVEL_BADGE[level]}`}>
                <LevelIcon level={level} />
                {levelLabel(t, level)} {fmt.int(urgent.byLevel[level])}
              </span>
            ))}
          </span>
        }
      >
        {urgent.items.length === 0 ? (
          <p className="px-5 pb-4 text-sm text-fg-muted">{u.empty}</p>
        ) : (
          <div className="relative min-h-0 flex-1 overflow-y-auto max-lg:max-h-[26rem]">
            <table className="w-full table-fixed border-collapse text-sm" aria-label={u.title}>
              <colgroup>
                <col className="w-12 sm:w-28" />
                <col className="w-12" />
                <col />
                <col className="w-16" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-surface-raised text-left text-xs text-fg-muted">
                <tr className="border-b border-line">
                  <th scope="col" className="px-3 py-1.5 font-medium">{u.colLevel}</th>
                  <th scope="col" className="px-2 py-1.5 font-medium">{u.colFactory}</th>
                  <th scope="col" className="px-2 py-1.5 font-medium">{u.colMaterial}</th>
                  <th scope="col" className="px-3 py-1.5 text-right font-medium">{u.doi}</th>
                </tr>
              </thead>
              <tbody>
                {urgent.items.map((p) => {
                  const problems = p.dataWarnings.filter((w) => !INFO_FLAGS.includes(w));
                  const shown = problems.slice(0, MAX_FLAG_CHIPS);
                  const hidden = problems.slice(MAX_FLAG_CHIPS);
                  return (
                    <tr key={`${p.factoryId}-${p.materialId}`} data-level={p.level} className={`relative border-b border-line align-top ${LEVEL_ROW[p.level] ?? ''}`}>
                      <td className="px-3 py-2">
                        <span title={levelLabel(t, p.level)} className={`inline-flex items-center gap-1 whitespace-nowrap rounded-chip border px-1.5 py-0.5 text-xs font-semibold ${LEVEL_BADGE[p.level]}`}>
                          <LevelIcon level={p.level} />
                          <span className="max-sm:sr-only">{levelLabel(t, p.level)}</span>
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        <span className="rounded-chip border border-line bg-surface-muted px-1.5 py-0.5 text-xs">{p.factoryCode}</span>
                      </td>
                      <td className="min-w-0 px-2 py-2">
                        <Link
                          to={positionOpenPath(snapshotDate, p.factoryId, p.materialId)}
                          aria-label={u.rowAria(p.materialCode, p.factoryCode, levelLabel(t, p.level), doi(p.doi))}
                          className={`font-medium text-fg after:absolute after:inset-0 after:content-[''] hover:underline max-md:min-h-10 ${FOCUS_RING}`}
                        >
                          {p.materialCode}
                        </Link>
                        <span className="block truncate text-xs text-fg-muted" title={p.materialName}>
                          {p.materialName}
                        </span>
                        {shown.length > 0 && (
                          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-1">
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
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums">{doi(p.doi)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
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
