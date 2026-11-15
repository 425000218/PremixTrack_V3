// Thân chi tiết một cặp (F04a, US-POS-01, AC-POS-01.3), dùng ở hai nơi: trang đầy đủ (PositionDetailPage) và panel trượt của bảng Vị thế
// (PositionPage + ui/Drawer). Cùng một API, cùng dữ liệu, không thêm số mới: chỉ gom khối thành nhóm có tiêu đề, số quan trọng (DOI, khả dụng,
// ngày hết hàng, tiêu hao/ngày) nằm trên cùng. Thứ tự: số chính → tồn kho và nhu cầu → dự phóng → đơn hàng và vận chuyển → khóa tồn.
// 403 là cặp ngoài phạm vi nhà máy được gán; 404 là ngày chưa nạp hoặc cặp không theo dõi. Chữ qua t, số và ngày qua fmt (US-ALL-04);
// thông báo lỗi do server trả giữ nguyên (AC-ALL-04.4). Công thức ở server (G3), đây chỉ hiển thị.
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { CreateBlockDialog, ReleaseBlockDialog, type ReleasableBlock } from '../blocks/BlockDialogs';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { Field, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_OK, BUTTON, FOCUS_RING } from '../ui/styles';
import { DemandOverrideSection } from './DemandOverrideSection';
import { canShowCreateBlock, canShowPlanButtons, canShowReleaseBlock, showPoLineStatus } from './detailLogic';
import { deliveryPlanPath } from './pairLinks';
import { ProjectionSection } from './ProjectionSection';
import { getPositionDetail, type PositionDetail } from './positionApi';
import { BlockedKg, FlagChips, formatAge, LevelBadge, useDisplay } from './positionUi';

/** Lỗi đang hiện: mã HTTP và nguyên văn thông báo server; chữ của client chọn lúc vẽ để đổi ngôn ngữ giữa chừng vẫn đúng. */
interface Failure {
  status: number | null;
  server: string | null;
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card title={title} band headingAs="h3" bodyClassName="flex flex-col gap-3 p-4">
      {children}
    </Card>
  );
}

/** Nhóm có tiêu đề: gom vài khối cùng chủ đề; tên nhóm là tên của vùng cho trình đọc màn hình. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="border-b border-line pb-1 text-xs font-bold uppercase tracking-wide text-fg-muted">
        {title}
      </h2>
      {children}
    </div>
  );
}

function Fact({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="font-medium">{value}</dd>
      {hint && <dd className="text-xs text-fg-muted">{hint}</dd>}
    </div>
  );
}

/** Ô số chính: chữ lớn, viền mảnh; không tô màu theo mức (màu mức nằm ở LevelBadge, BR-10). */
function Key({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded border border-line bg-surface p-3">
      <dt className="text-xs text-fg-muted">{label}</dt>
      <dd className="text-lg font-bold leading-tight">{value}</dd>
      {hint && <dd className="text-xs text-fg-muted">{hint}</dd>}
    </div>
  );
}

// Đầu bảng cùng kiểu DataTable: nền xanh nhạt 12%, chữ xanh; hàng chẵn tô xanh 5% (xem ROW).
const HEAD = 'bg-primary-tint text-primary';
const TH = 'px-3 py-2 font-semibold';
const TD = 'px-3 py-2';
const ROW = 'border-t border-line even:bg-primary-soft';

export interface PositionDetailBodyProps {
  factoryId: string;
  materialId: string;
  snapshotDate?: string;
  /** page: có tiêu đề h1 của cặp; drawer: tiêu đề đã nằm ở Drawer nên bỏ. */
  layout: 'page' | 'drawer';
  /** Gọi sau khi sửa nhu cầu hoặc khóa / mở khóa xong, để màn chứa (bảng Vị thế phía sau khung trượt) tải lại số đã tính. */
  onChanged?(): void;
  /** Gọi khi tải xong chi tiết: khung trượt dùng để đặt tiêu đề khi cặp không nằm trong trang đang hiện của bảng (AC-POS-01.22). */
  onLoaded?(info: { factoryCode: string; materialCode: string; materialName: string }): void;
}

export function PositionDetailBody({ factoryId, materialId, snapshotDate, layout, onChanged, onLoaded }: PositionDetailBodyProps) {
  const { t, kg, doi, date } = useDisplay();
  const { user } = useAuth();
  const d = t.position.detail;
  const [detail, setDetail] = useState<PositionDetail | null>(null);
  const [error, setError] = useState<Failure | null>(null);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  // Hộp thoại khóa / mở khóa mở từ mục "Lệnh khóa" (AC-LOC-02.6, AC-LOC-02.7); notice là thông báo sau khi lưu.
  const [blockDialog, setBlockDialog] = useState<null | { kind: 'create' } | { kind: 'release'; block: ReleasableBlock }>(null);
  const [notice, setNotice] = useState<((m: typeof t) => string) | null>(null);
  // Lọc bảng TO theo kho đi (Q-061 a): chỉ lọc dữ liệu đã có trên màn hình, không gọi thêm API; '' = tất cả.
  const [transitFrom, setTransitFrom] = useState('');
  useEffect(() => {
    setTransitFrom('');
    setNotice(null);
    setBlockDialog(null);
  }, [factoryId, materialId, snapshotDate]);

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
  const emptyList = <p className="text-sm text-fg-muted">{d.emptyList}</p>;

  const p = detail?.position;
  useEffect(() => {
    if (p) onLoaded?.({ factoryCode: p.factoryCode, materialCode: p.materialCode, materialName: p.materialName });
  }, [p?.factoryId, p?.materialId]); // eslint-disable-line react-hooks/exhaustive-deps
  const lockPair = useMemo(
    () => (p ? { factoryId: p.factoryId, factoryCode: p.factoryCode, materialId: p.materialId, materialCode: p.materialCode, materialName: p.materialName } : null),
    [p?.factoryId, p?.factoryCode, p?.materialId, p?.materialCode, p?.materialName], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const changed = () => {
    setReloadKey((k) => k + 1);
    onChanged?.();
  };
  const drawer = layout === 'drawer';
  // Nút lịch giao (AC-SUP-06.10, .14): chỉ ẩn / hiện; quyền và phạm vi nhà máy do server kiểm khi mở Kế hoạch giao (G5).
  const showPlanButtons = p ? canShowPlanButtons(user, p.factoryId) : false;
  const planPath = (po: string | null) => (p && detail ? deliveryPlanPath(p, po, detail.snapshotDate) : '#');
  const planButton = `${BUTTON} min-h-8 px-2 py-0.5 text-xs`;
  const anyRelease = p ? (detail?.lines.blocks ?? []).some((b) => canShowReleaseBlock(user, p.factoryId, b.endDate)) : false;
  // Ô chọn chỉ liệt kê kho đi có trong dữ liệu server trả về (phạm vi nhà máy do server kiểm, G5).
  const transitAll = detail?.lines.inTransit ?? [];
  const transitFromOptions = [...new Set(transitAll.map((x) => x.fromFactoryCode))].sort();
  const transitSelected = transitFromOptions.includes(transitFrom) ? transitFrom : '';
  const transitRows = transitSelected === '' ? transitAll : transitAll.filter((x) => x.fromFactoryCode === transitSelected);
  return (
    <div className="flex flex-col gap-4">
      {loading && <p className="text-sm text-fg-muted">{t.common.loading}</p>}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{errorMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{t.position.retry}</Button>
        </div>
      )}

      {detail && p && (
        <>
          <header className="flex flex-col gap-1">
            {layout === 'page' && (
              <h1 className="text-xl font-bold">
                {p.factoryCode} · {p.materialCode} — {p.materialName}
              </h1>
            )}
            <p className="flex flex-wrap items-center gap-2 text-sm text-fg-muted">
              <LevelBadge level={p.level} />
              <span>
                {d.snapshot(date(detail.snapshotDate))} · {p.category} · {p.materialGroup}
              </span>
            </p>
            <FlagChips flags={p.dataWarnings} poLateAge={p.poLateAge} usageDeviation={p.usageDeviation} />
          </header>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Key label={d.stock.doi} value={doi(p.doi)} />
            <Key label={d.stock.available} value={kg(p.availableKg)} hint={d.stock.availableHint} />
            <Key label={d.stock.stockoutDate} value={date(p.stockoutDate)} />
            <Key label={d.usage.used} value={kg(p.dailyKg)} />
          </dl>

          <Group title={d.group.stockDemand}>
            <Section title={d.stock.title}>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Fact label={d.stock.soh} value={kg(p.sohKg)} />
                <Fact label={d.stock.blocked} value={<BlockedKg value={p.blockedKg} />} />
                <Fact label={d.stock.inTransit} value={kg(p.inTransitKg)} />
                <Fact label={d.stock.poPending} value={kg(p.poPendingKg)} />
                <Fact label={d.stock.cover} value={doi(p.coverDoi)} hint={d.stock.coverHint} />
              </dl>
              <p className="text-xs text-fg-muted">{d.stock.doiHint}</p>
            </Section>

            <Section title={d.usage.title}>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Fact label={d.usage.demand} value={kg(p.demandMonthKg)} hint={p.demandOverrideKg !== null ? d.usage.demandManual : d.usage.demandForecast} />
                <Fact label={d.usage.forecast} value={kg(p.forecastMonthKg)} hint={p.forecastVersionDate ? (p.forecastSource ? d.usage.forecastSource[p.forecastSource](date(p.forecastVersionDate)) : d.usage.forecastVersion(date(p.forecastVersionDate))) : undefined} />
                <Fact label={d.usage.planned} value={kg(p.stdDailyKg)} />
                <Fact label={d.usage.mtd} value={kg(p.mtdUsageKg)} hint={d.usage.activeDays(p.activeDays)} />
                <Fact label={d.usage.actual} value={kg(p.actualDailyKg)} />
                <Fact label={d.usage.used} value={kg(p.dailyKg)} hint={d.usage.usedHint} />
              </dl>
              {p.demandOverride && (
                <p className="text-sm text-fg-muted">
                  {d.usage.override(kg(p.demandOverride.demandKg), date(p.demandOverride.effectiveDate), p.demandOverride.createdBy, p.demandOverride.reason)}
                </p>
              )}
            </Section>

            <DemandOverrideSection
              factoryId={p.factoryId}
              materialId={p.materialId}
              snapshotDate={detail.snapshotDate}
              usedKg={p.demandMonthKg}
              override={p.demandOverride}
              forecastNewer={p.dataWarnings.includes('FORECAST_NEWER_THAN_OVERRIDE')}
              onSaved={changed}
            />

            <Section title={d.thresholds.title}>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Fact label={d.thresholds.critical} value={p.thresholds.criticalDays} />
                <Fact label={d.thresholds.warning} value={p.thresholds.warningDays} />
                <Fact label={d.thresholds.overstock} value={p.thresholds.overstockDays} />
                <Fact label={d.thresholds.source} value={d.thresholdSource[p.thresholds.source]} />
              </dl>
            </Section>
          </Group>

          <Group title={d.group.projection}>
            <ProjectionSection projection={detail.projection} />
          </Group>

          <Group title={d.group.orders}>
            <Section title={d.po.title(detail.lines.purchaseOrders.length)}>
              {showPlanButtons && (
                <div>
                  <Link className={`${BUTTON} text-sm`} to={planPath(null)}>
                    {d.po.addScheduleGeneral}
                  </Link>
                </div>
              )}
              {detail.lines.purchaseOrders.length === 0 ? (
                emptyList
              ) : (
                <div className={drawer ? 'max-sm:overflow-x-auto' : 'overflow-x-auto'}>
                  <table className={`w-full text-left text-sm ${drawer ? '' : 'min-w-max'}`}>
                    <thead className={HEAD}>
                      <tr>
                        <th className={TH}>{d.po.poNumber}</th>
                        <th className={TH}>{d.po.supplier}</th>
                        <th className={`${TH} text-right`}>{d.po.remaining}</th>
                        <th className={TH}>{d.po.created}</th>
                        <th className={TH}>{d.po.age}</th>
                        {showPoLineStatus(layout) && <th className={TH}>{d.po.status}</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.lines.purchaseOrders.map((l) => (
                        <tr key={`${l.poNumber}-${l.createdDate ?? ''}`} className={`${ROW} ${l.lateReceipt ? 'bg-danger-soft text-danger-soft-fg even:bg-danger-soft' : ''}`}>
                          <td className={TD}>
                            {l.poNumber}
                            {showPlanButtons && (
                              <Link className={`${planButton} ml-2`} to={planPath(l.poNumber)} aria-label={d.po.addScheduleAria(l.poNumber)}>
                                {d.po.addSchedule}
                              </Link>
                            )}
                          </td>
                          <td className={TD}>
                            {drawer ? (
                              // Khung trượt chỉ hiện mã NCC; tên đầy đủ hiện khi rê chuột hoặc nhận tiêu điểm (AC-POS-01.21).
                              <span tabIndex={0} title={l.supplierName ?? undefined} aria-label={`${l.supplierCode} · ${l.supplierName}`} className={`group relative cursor-help rounded ${FOCUS_RING}`}>
                                {l.supplierCode}
                                <span aria-hidden="true" className="pointer-events-none absolute left-0 top-full z-10 mt-1 hidden w-max max-w-56 rounded border border-line bg-surface-raised px-2 py-1 text-xs text-fg group-hover:block group-focus:block">
                                  {l.supplierName}
                                </span>
                              </span>
                            ) : (
                              <>
                                {l.supplierCode} · {l.supplierName}
                              </>
                            )}
                          </td>
                          <td className={`${TD} text-right`}>{kg(l.remainingKg)}</td>
                          <td className={TD}>{date(l.createdDate)}</td>
                          <td className={TD}>
                            {formatAge(t, l.age)}
                            {l.lateReceipt && <span className="ml-2 rounded border border-danger/40 bg-surface px-1.5 py-0.5 text-xs font-semibold text-danger">{d.po.late}</span>}
                          </td>
                          {showPoLineStatus(layout) && <td className={TD}>{l.lineStatus ?? t.position.dash}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="text-xs text-fg-muted">{d.po.basis(detail.poAgeBasis.reference, date(detail.poAgeBasis.refDate), detail.poAgeBasis.lateMonths)}</p>
            </Section>

            <Section title={d.transit.title(transitRows.length)}>
              {transitAll.length > 0 && (
                <Field label={d.transit.filterFactory} className="max-w-xs">
                  {(c) => (
                    <Select {...c} value={transitSelected} onChange={(e) => setTransitFrom(e.target.value)}>
                      <option value="">{d.transit.filterAll}</option>
                      {transitFromOptions.map((code) => (
                        <option key={code} value={code}>
                          {code}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              )}
              {transitRows.length === 0 ? (
                transitAll.length === 0 ? emptyList : <p className="text-sm text-fg-muted">{d.transit.emptyFiltered}</p>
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
                      {transitRows.map((tr) => (
                        <tr key={tr.transferNumber} className={ROW}>
                          <td className={TD}>
                            <Link className={`inline-flex items-center rounded text-primary hover:underline max-md:-my-2.5 max-md:min-h-10 ${FOCUS_RING}`} to={`/transfers/${encodeURIComponent(tr.transferNumber)}`}>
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
              <p className="text-xs text-fg-muted">{d.receipts.note}</p>
            </Section>
          </Group>

          <Group title={d.group.blocks}>
            <Section title={d.blocks.title(detail.lines.blocks.length)}>
              {notice && (
                <p role="status" className={ALERT_OK}>
                  {notice(t)}
                </p>
              )}
              {canShowCreateBlock(user, p.factoryId) && (
                <div>
                  <Button variant="primary" onClick={() => setBlockDialog({ kind: 'create' })}>
                    {d.blocks.lock}
                  </Button>
                </div>
              )}
              {detail.lines.blocks.length === 0 ? (
                emptyList
              ) : (
                <div className={drawer ? 'max-sm:overflow-x-auto' : 'overflow-x-auto'}>
                  <table className={`w-full text-left text-sm ${drawer ? '' : 'min-w-max'}`}>
                    <thead className={HEAD}>
                      <tr>
                        <th className={`${TH} text-right`}>{d.blocks.kg}</th>
                        <th className={TH}>{d.blocks.reason}</th>
                        <th className={TH}>{d.blocks.from}</th>
                        <th className={TH}>{d.blocks.to}</th>
                        {anyRelease && (
                          <th className={TH}>
                            <span className="sr-only">{d.blocks.actions}</span>
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {detail.lines.blocks.map((b) => (
                        <tr key={b.blockId} className={ROW}>
                          <td className={`${TD} text-right`}><BlockedKg value={b.blockedKg} /></td>
                          <td className={TD}>{b.reason ?? t.position.dash}</td>
                          <td className={TD}>{date(b.startDate)}</td>
                          <td className={TD}>{b.endDate ? date(b.endDate) : d.blocks.open}</td>
                          {anyRelease && (
                            <td className={`${TD} text-right`}>
                              {canShowReleaseBlock(user, p.factoryId, b.endDate) && (
                                <Button onClick={() => setBlockDialog({ kind: 'release', block: { blockId: b.blockId, factoryCode: p.factoryCode, materialCode: p.materialCode, materialName: p.materialName, blockedKg: b.blockedKg, startDate: b.startDate } })}>
                                  {d.blocks.release}
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Section>
          </Group>

          {blockDialog?.kind === 'create' && lockPair && (
            <CreateBlockDialog
              pair={lockPair}
              defaultStartDate={detail.snapshotDate}
              onClose={() => setBlockDialog(null)}
              onSaved={() => {
                setBlockDialog(null);
                setNotice(() => (m: typeof t) => m.position.detail.blocks.created);
                changed();
              }}
            />
          )}
          {blockDialog?.kind === 'release' && (
            <ReleaseBlockDialog
              block={blockDialog.block}
              onClose={() => setBlockDialog(null)}
              onSaved={() => {
                setBlockDialog(null);
                setNotice(() => (m: typeof t) => m.position.detail.blocks.released);
                changed();
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
