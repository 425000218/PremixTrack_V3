// Khung chi tiết một cặp (F04a, US-POS-01, AC-POS-01.3): thành phần tính, ngưỡng đang áp dụng, dòng PO (FIFO, tuổi, tô đỏ dòng
// trễ hạn nhận), TO đi đường, lệnh khóa, phiếu nhận sau ngày chốt. Mục "Nhu cầu tháng" (F04b) cho sửa, bỏ nhu cầu khi có quyền; khóa, kế hoạch giao ở các bước sau.
// Dự phóng tồn 28 ngày (F04c) ở ProjectionSection. 403 là cặp ngoài phạm vi nhà máy được gán; 404 là ngày chưa nạp hoặc cặp không theo dõi.
// Chữ qua t, số và ngày qua fmt (US-ALL-04); thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4).
import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError, localizeApiMessage } from '../api/client';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { ALERT_ERROR, BUTTON, CARD } from '../ui/styles';
import { DemandOverrideSection } from './DemandOverrideSection';
import { ProjectionSection } from './ProjectionSection';
import { getPositionDetail, type PositionDetail } from './positionApi';
import { FlagChips, formatAge, LevelBadge, useDisplay } from './positionUi';

/** Lỗi đang hiện: mã HTTP và nguyên văn thông báo server; chữ của client chọn lúc vẽ để đổi ngôn ngữ giữa chừng vẫn đúng. */
interface Failure {
  status: number | null;
  server: string | null;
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

const HEAD = 'bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300';
const TH = 'px-3 py-2 font-medium';
const TD = 'px-3 py-2';
const ROW = 'border-t border-slate-100 dark:border-slate-800';

export function PositionDetailPage() {
  const { t, kg, doi, date } = useDisplay();
  const d = t.position.detail;
  const [params] = useSearchParams();
  const factoryId = params.get('factoryId') ?? '';
  const materialId = params.get('materialId') ?? '';
  const snapshotDate = params.get('snapshotDate') ?? undefined;
  const [detail, setDetail] = useState<PositionDetail | null>(null);
  const [error, setError] = useState<Failure | null>(null);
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
        setError(err instanceof ApiError ? { status: err.status, server: err.message } : { status: null, server: null });
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [factoryId, materialId, snapshotDate, reloadKey]);

  // 404 và 403 dùng câu của client (hiểu theo ngữ cảnh màn hình); lỗi khác hiện nguyên văn server.
  const errorMessage = (e: Failure) => (e.status === 404 ? d.notFound : e.status === 403 ? d.forbidden : (e.server !== null ? localizeApiMessage(e.server) : d.loadError));
  const emptyList = <p className="text-sm text-slate-500 dark:text-slate-400">{d.emptyList}</p>;

  const p = detail?.position;
  return (
    <section className="flex flex-col gap-4">
      <Link to="/position" className="text-sm text-sky-700 hover:underline dark:text-sky-400">
        {d.back}
      </Link>
      <StaleDataBanner />

      {loading && <p className="text-sm text-slate-500">{t.common.loading}</p>}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{errorMessage(error)}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.position.retry}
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
                {d.snapshot(date(detail.snapshotDate))} · {p.category} · {p.materialGroup}
              </span>
            </p>
            <FlagChips flags={p.dataWarnings} poLateAge={p.poLateAge} usageDeviation={p.usageDeviation} />
          </header>

          <Section title={d.stock.title}>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label={d.stock.soh} value={kg(p.sohKg)} />
              <Fact label={d.stock.blocked} value={kg(p.blockedKg)} />
              <Fact label={d.stock.available} value={kg(p.availableKg)} hint={d.stock.availableHint} />
              <Fact label={d.stock.doi} value={doi(p.doi)} hint={d.stock.doiHint} />
              <Fact label={d.stock.stockoutDate} value={date(p.stockoutDate)} />
              <Fact label={d.stock.inTransit} value={kg(p.inTransitKg)} />
              <Fact label={d.stock.poPending} value={kg(p.poPendingKg)} />
              <Fact label={d.stock.cover} value={doi(p.coverDoi)} hint={d.stock.coverHint} />
            </dl>
          </Section>

          <Section title={d.usage.title}>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label={d.usage.demand} value={kg(p.demandMonthKg)} hint={p.demandOverrideKg !== null ? d.usage.demandManual : d.usage.demandForecast} />
              <Fact label={d.usage.forecast} value={kg(p.forecastMonthKg)} hint={p.forecastVersionDate ? d.usage.forecastVersion(date(p.forecastVersionDate)) : undefined} />
              <Fact label={d.usage.planned} value={kg(p.stdDailyKg)} />
              <Fact label={d.usage.mtd} value={kg(p.mtdUsageKg)} hint={d.usage.activeDays(p.activeDays)} />
              <Fact label={d.usage.actual} value={kg(p.actualDailyKg)} />
              <Fact label={d.usage.used} value={kg(p.dailyKg)} hint={d.usage.usedHint} />
            </dl>
            {p.demandOverride && (
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {d.usage.override(kg(p.demandOverride.demandKg), date(p.demandOverride.effectiveDate), p.demandOverride.createdBy, p.demandOverride.reason)}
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

          <Section title={d.thresholds.title}>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Fact label={d.thresholds.critical} value={p.thresholds.criticalDays} />
              <Fact label={d.thresholds.warning} value={p.thresholds.warningDays} />
              <Fact label={d.thresholds.overstock} value={p.thresholds.overstockDays} />
              <Fact label={d.thresholds.source} value={d.thresholdSource[p.thresholds.source]} />
            </dl>
          </Section>

          <Section title={d.po.title(detail.lines.purchaseOrders.length)}>
            {detail.lines.purchaseOrders.length === 0 ? (
              emptyList
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>{d.po.poNumber}</th>
                      <th className={TH}>{d.po.supplier}</th>
                      <th className={`${TH} text-right`}>{d.po.remaining}</th>
                      <th className={TH}>{d.po.created}</th>
                      <th className={TH}>{d.po.age}</th>
                      <th className={TH}>{d.po.status}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.purchaseOrders.map((l) => (
                      <tr key={`${l.poNumber}-${l.createdDate ?? ''}`} className={`${ROW} ${l.lateReceipt ? 'bg-red-50 text-red-900 dark:bg-red-900/20 dark:text-red-200' : ''}`}>
                        <td className={TD}>{l.poNumber}</td>
                        <td className={TD}>
                          {l.supplierCode} · {l.supplierName}
                        </td>
                        <td className={`${TD} text-right`}>{kg(l.remainingKg)}</td>
                        <td className={TD}>{date(l.createdDate)}</td>
                        <td className={TD}>
                          {formatAge(t, l.age)}
                          {l.lateReceipt && <span className="ml-2 rounded bg-red-100 px-1.5 py-0.5 text-xs font-semibold dark:bg-red-900/40">{d.po.late}</span>}
                        </td>
                        <td className={TD}>{l.lineStatus ?? t.position.dash}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">{d.po.basis(detail.poAgeBasis.reference, date(detail.poAgeBasis.refDate), detail.poAgeBasis.lateMonths)}</p>
          </Section>

          <Section title={d.transit.title(detail.lines.inTransit.length)}>
            {detail.lines.inTransit.length === 0 ? (
              emptyList
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>{d.transit.toNumber}</th>
                      <th className={TH}>{d.transit.from}</th>
                      <th className={TH}>{d.transit.shipped}</th>
                      <th className={`${TH} text-right`}>{d.transit.shippedKg}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.inTransit.map((tr) => (
                      <tr key={tr.transferNumber} className={ROW}>
                        <td className={TD}>
                          <Link className="text-sky-700 hover:underline dark:text-sky-400" to={`/transfers/${encodeURIComponent(tr.transferNumber)}`}>
                            {tr.transferNumber}
                          </Link>
                        </td>
                        <td className={TD}>{tr.fromFactoryCode}</td>
                        <td className={TD}>{date(tr.shippedDate)}</td>
                        <td className={`${TD} text-right`}>{kg(tr.shippedKg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title={d.blocks.title(detail.lines.blocks.length)}>
            {detail.lines.blocks.length === 0 ? (
              emptyList
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={`${TH} text-right`}>{d.blocks.kg}</th>
                      <th className={TH}>{d.blocks.reason}</th>
                      <th className={TH}>{d.blocks.from}</th>
                      <th className={TH}>{d.blocks.to}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.blocks.map((b) => (
                      <tr key={b.blockId} className={ROW}>
                        <td className={`${TD} text-right`}>{kg(b.blockedKg)}</td>
                        <td className={TD}>{b.reason ?? t.position.dash}</td>
                        <td className={TD}>{date(b.startDate)}</td>
                        <td className={TD}>{b.endDate ? date(b.endDate) : d.blocks.open}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Section>

          <Section title={d.receipts.title(detail.lines.receiptsAfter.length)}>
            {detail.lines.receiptsAfter.length === 0 ? (
              emptyList
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-max text-left text-sm">
                  <thead className={HEAD}>
                    <tr>
                      <th className={TH}>{d.receipts.number}</th>
                      <th className={TH}>{d.receipts.poNumber}</th>
                      <th className={TH}>{d.receipts.date}</th>
                      <th className={`${TH} text-right`}>{d.receipts.kg}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detail.lines.receiptsAfter.map((r) => (
                      <tr key={r.receiptNumber} className={ROW}>
                        <td className={TD}>{r.receiptNumber}</td>
                        <td className={TD}>{r.poNumber}</td>
                        <td className={TD}>{date(r.inventoryDate)}</td>
                        <td className={`${TD} text-right`}>{kg(r.receivedKg)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">{d.receipts.note}</p>
          </Section>
        </>
      )}
    </section>
  );
}
