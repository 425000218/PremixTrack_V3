// Khung chi tiết một cặp (F04a, US-POS-01, AC-POS-01.3): thành phần tính, ngưỡng đang áp dụng, dòng PO (FIFO, tuổi, tô đỏ dòng
// trễ hạn nhận), TO đi đường, lệnh khóa, phiếu nhận sau ngày chốt. Mục "Nhu cầu tháng" (F04b) cho sửa, bỏ nhu cầu khi có quyền; khóa, kế hoạch giao ở các bước sau.
// Dự phóng tồn 28 ngày (F04c) ở ProjectionSection. 403 là cặp ngoài phạm vi nhà máy được gán; 404 là ngày chưa nạp hoặc cặp không theo dõi.
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { ALERT_ERROR, BUTTON, CARD } from '../ui/styles';
import { DemandOverrideSection } from './DemandOverrideSection';
import { ProjectionSection } from './ProjectionSection';
import { getPositionDetail, type PositionDetail } from './positionApi';
import { FlagChips, formatAge, formatDate, formatDoi, formatKg, LevelBadge } from './positionUi';

const SOURCE_LABEL = { DEFAULT: 'Mặc định', LOW_USAGE: 'NL dùng ít', OVERRIDE: 'Ghi đè của cặp' } as const;

function errorText(err: unknown): string {
  if (err instanceof ApiError && err.status === 404) return 'Không tìm thấy: ngày chốt chưa nạp hoặc cặp không được theo dõi';
  if (err instanceof ApiError && err.status === 403) return 'Cặp này không thuộc nhà máy được gán cho tài khoản của bạn';
  return err instanceof ApiError ? err.message : 'Không tải được chi tiết cặp';
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={`${CARD} flex flex-col gap-3 p-4`}>
      <h2 className="font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="font-medium">{value}</dd>
      {hint && <dd className="text-xs text-slate-500 dark:text-slate-400">{hint}</dd>}
    </div>
  );
}

const EMPTY = <p className="text-sm text-slate-500 dark:text-slate-400">Không có dòng nào.</p>;
const HEAD = 'bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300';
const TH = 'px-3 py-2 font-medium';
const TD = 'px-3 py-2';
const ROW = 'border-t border-slate-100 dark:border-slate-800';

export function PositionDetailPage() {
  const [params] = useSearchParams();
  const factoryId = params.get('factoryId') ?? '';
  const materialId = params.get('materialId') ?? '';
  const snapshotDate = params.get('snapshotDate') ?? undefined;
  const [detail, setDetail] = useState<PositionDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getPositionDetail({ factoryId, materialId, snapshotDate }, controller.signal)
      .then(setDetail)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setDetail(null);
        setError(errorText(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [factoryId, materialId, snapshotDate, reloadKey]);

  const p = detail?.position;
  return (
    <section className="flex flex-col gap-4">
      <Link to="/position" className="text-sm text-sky-700 hover:underline dark:text-sky-400">
        ← Bảng vị thế
      </Link>
      <StaleDataBanner />

      {loading && <p className="text-sm text-slate-500">Đang tải…</p>}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}

      {detail && p && (
        <>
          <header className="flex flex-col gap-1">
            <h1 className="text-xl font-semibold">
              {p.factoryCode} · {p.materialCode} — {p.materialName}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
              <LevelBadge level={p.level} />
              <span>
                Ngày chốt {formatDate(detail.snapshotDate)} · {p.category} · {p.materialGroup}
              </span>
            </p>
            <FlagChips flags={p.dataWarnings} poLateAge={p.poLateAge} usageDeviation={p.usageDeviation} />
          </header>

          <Section title="Tồn kho và ngày hết hàng">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label="SOH (kg)" value={formatKg(p.sohKg)} />
              <Fact label="Lệnh khóa (kg)" value={formatKg(p.blockedKg)} />
              <Fact label="Tồn khả dụng (kg)" value={formatKg(p.availableKg)} hint="SOH − khóa, không âm" />
              <Fact label="DOI (ngày)" value={formatDoi(p.doi)} hint="Khả dụng ÷ tiêu hao/ngày" />
              <Fact label="Ngày hết hàng" value={formatDate(p.stockoutDate)} />
              <Fact label="Hàng đi đường (kg)" value={formatKg(p.inTransitKg)} />
              <Fact label="PO đang về (kg)" value={formatKg(p.poPendingKg)} />
              <Fact label="Số ngày được bảo vệ" value={formatDoi(p.coverDoi)} hint="Chỉ hiển thị, không đổi mức" />
            </dl>
          </Section>

          <Section title="Tiêu hao mỗi ngày">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label="Nhu cầu tháng (kg)" value={formatKg(p.demandMonthKg)} hint={p.demandOverrideKg !== null ? 'Số sửa tay đang áp dụng' : 'Dự báo của file'} />
              <Fact label="Dự báo của file (kg)" value={formatKg(p.forecastMonthKg)} hint={p.forecastVersionDate ? `Version ${formatDate(p.forecastVersionDate)}` : undefined} />
              <Fact label="Theo kế hoạch (kg/ngày)" value={formatKg(p.stdDailyKg)} />
              <Fact label="Thực tế MTD (kg)" value={formatKg(p.mtdUsageKg)} hint={`${p.activeDays} ngày chạy máy`} />
              <Fact label="Thực tế (kg/ngày)" value={formatKg(p.actualDailyKg)} />
              <Fact label="Dùng để tính (kg/ngày)" value={formatKg(p.dailyKg)} hint="Lớn hơn của hai số trên" />
            </dl>
            {p.demandOverride && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Số sửa tay {formatKg(p.demandOverride.demandKg)} kg (áp dụng từ {formatDate(p.demandOverride.effectiveDate)}) bởi {p.demandOverride.createdBy}:{' '}
                {p.demandOverride.reason}
              </p>
            )}
          </Section>

          <DemandOverrideSection
            factoryId={p.factoryId}
            materialId={p.materialId}
            forecastNewer={p.dataWarnings.includes('FORECAST_NEWER_THAN_OVERRIDE')}
            onSaved={() => setReloadKey((k) => k + 1)}
          />

          <ProjectionSection projection={detail.projection} />

          <Section title="Ngưỡng đang áp dụng">
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label="Nguy cấp dưới (ngày)" value={p.thresholds.criticalDays} />
              <Fact label="Cảnh báo dưới (ngày)" value={p.thresholds.warningDays} />
              <Fact label="Tồn dư trên (ngày)" value={p.thresholds.overstockDays} />
              <Fact label="Nguồn ngưỡng" value={SOURCE_LABEL[p.thresholds.source]} />
            </dl>
          </Section>

          <Section title={`PO đang về (${detail.lines.purchaseOrders.length} dòng, cũ trước)`}>
            {detail.lines.purchaseOrders.length === 0 ? (
              EMPTY
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>Số PO</th>
                      <th className={TH}>NCC</th>
                      <th className={`${TH} text-right`}>Còn lại (kg)</th>
                      <th className={TH}>Ngày tạo</th>
                      <th className={TH}>Tuổi</th>
                      <th className={TH}>Trạng thái dòng</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.purchaseOrders.map((l) => (
                      <tr key={`${l.poNumber}-${l.createdDate ?? ''}`} className={`${ROW} ${l.lateReceipt ? 'bg-red-50 text-red-900 dark:bg-red-900/20 dark:text-red-200' : ''}`}>
                        <td className={TD}>{l.poNumber}</td>
                        <td className={TD}>
                          {l.supplierCode} · {l.supplierName}
                        </td>
                        <td className={`${TD} text-right`}>{formatKg(l.remainingKg)}</td>
                        <td className={TD}>{formatDate(l.createdDate)}</td>
                        <td className={TD}>
                          {formatAge(l.age)}
                          {l.lateReceipt && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold dark:bg-red-900/40">Trễ hạn nhận</span>}
                        </td>
                        <td className={TD}>{l.lineStatus ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Tuổi tính tới {detail.poAgeBasis.reference === 'TODAY' ? 'hôm nay' : 'ngày chốt'} ({formatDate(detail.poAgeBasis.refDate)}); trễ hạn nhận từ{' '}
              {detail.poAgeBasis.lateMonths} tháng.
            </p>
          </Section>

          <Section title={`TO đang đi đường (${detail.lines.inTransit.length})`}>
            {detail.lines.inTransit.length === 0 ? (
              EMPTY
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>Số TO</th>
                      <th className={TH}>Kho đi</th>
                      <th className={TH}>Ngày xuất</th>
                      <th className={`${TH} text-right`}>Kg xuất</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.inTransit.map((t) => (
                      <tr key={t.transferNumber} className={ROW}>
                        <td className={TD}>
                          <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/transfers/${encodeURIComponent(t.transferNumber)}`}>
                            {t.transferNumber}
                          </Link>
                        </td>
                        <td className={TD}>{t.fromFactoryCode}</td>
                        <td className={TD}>{formatDate(t.shippedDate)}</td>
                        <td className={`${TD} text-right`}>{formatKg(t.shippedKg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title={`Lệnh khóa đang hiệu lực (${detail.lines.blocks.length})`}>
            {detail.lines.blocks.length === 0 ? (
              EMPTY
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={`${TH} text-right`}>Kg khóa</th>
                      <th className={TH}>Lý do</th>
                      <th className={TH}>Từ ngày</th>
                      <th className={TH}>Đến ngày</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.blocks.map((b) => (
                      <tr key={b.blockId} className={ROW}>
                        <td className={`${TD} text-right`}>{formatKg(b.blockedKg)}</td>
                        <td className={TD}>{b.reason ?? '—'}</td>
                        <td className={TD}>{formatDate(b.startDate)}</td>
                        <td className={TD}>{b.endDate ? formatDate(b.endDate) : 'Chưa mở khóa'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title={`Phiếu nhận sau ngày chốt (${detail.lines.receiptsAfter.length})`}>
            {detail.lines.receiptsAfter.length === 0 ? (
              EMPTY
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>Số phiếu</th>
                      <th className={TH}>Số PO</th>
                      <th className={TH}>Ngày nhận</th>
                      <th className={`${TH} text-right`}>Kg nhận</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.receiptsAfter.map((r) => (
                      <tr key={r.receiptNumber} className={ROW}>
                        <td className={TD}>{r.receiptNumber}</td>
                        <td className={TD}>{r.poNumber}</td>
                        <td className={TD}>{formatDate(r.inventoryDate)}</td>
                        <td className={`${TD} text-right`}>{formatKg(r.receivedKg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">Chỉ hiển thị: số này đã nằm trong PO đang về của ngày chốt, không cộng vào tồn.</p>
          </Section>
        </>
      )}
    </section>
  );
}
