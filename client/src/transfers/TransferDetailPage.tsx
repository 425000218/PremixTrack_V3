// Màn hình chi tiết một TO (plan TASK-TO, US-TO-03): đầu trang (kho đi, kho đến, trạng thái tổng hợp) và các dòng
// nguyên liệu. Chỉ đọc. 404 và 403 báo rõ; 403 là TO ngoài phạm vi nhà máy được gán (BR-45).
import { StickyTableFrame } from '../ui/StickyTableFrame';
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ApiError , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import type { Messages } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { Card } from '../ui/Card';
import { MaterialCell } from '../ui/MaterialCell';
import { ALERT_ERROR, FOCUS_RING } from '../ui/styles';
import { getTransfer, type TransferDetail } from './transferApi';
import { TransferStatus } from './TransferStatus';
import { BackToPosition } from './BackToPosition';

function errorText(err: unknown, t: Messages): string {
  if (err instanceof ApiError && err.status === 404) return t.transfers.detail.notFound;
  if (err instanceof ApiError && err.status === 403) return t.transfers.detail.forbidden;
  return err instanceof ApiError ? err.message : t.transfers.detail.loadFailed;
}

export function TransferDetailPage() {
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const { user } = useAuth();
  const date = (iso: string | null) => fmt.date(iso, user?.timeZone ?? '');
  const { transferNumber = '' } = useParams();
  const [params] = useSearchParams();
  const [detail, setDetail] = useState<TransferDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    getTransfer(transferNumber, controller.signal)
      .then(setDetail)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setDetail(null);
        setError(errorText(err, tRef.current));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [transferNumber]);

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/transfers" className={`inline-flex items-center self-start rounded text-sm font-medium text-primary hover:underline max-md:min-h-10 ${FOCUS_RING}`}>
          {t.transfers.detail.back}
        </Link>
        {/* AC-POS-01.111: chỉ hiện khi vào từ chi tiết cặp (from=position, cặp hợp lệ). */}
        <BackToPosition params={params} />
      </div>

      {loading && <p className="text-sm text-fg-muted">{t.common.loading}</p>}

      {error && (
        <div role="alert" className={ALERT_ERROR}>
          {localizeApiMessage(error)}
        </div>
      )}

      {detail && (
        <>
          <PageHeader title={t.transfers.detail.title(detail.transferNumber)} />
          <div className="rounded-card border border-line bg-primary-soft px-3 py-2">
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-fg-muted">{t.transfers.col.fromFactory}</dt>
                <dd className="font-medium">{detail.fromFactoryCode}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t.transfers.col.toFactory}</dt>
                <dd className="font-medium">{detail.toFactoryCode}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t.transfers.detail.headStatus}</dt>
                <dd>
                  <TransferStatus status={detail.displayStatus} />
                </dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t.transfers.detail.asOf}</dt>
                <dd className="font-medium">{date(detail.snapshotDate)}</dd>
              </div>
            </dl>
          </div>

          <Card title={t.transfers.detail.lines} band bodyClassName="p-0">
            <StickyTableFrame>
            <table className="w-full text-left text-sm">
              <thead className="bg-primary-tint text-primary">
                <tr>
                  <th className="px-3 py-2 font-semibold">{t.transfers.col.materialCode}</th>
                  <th className="px-3 py-2 font-semibold">{t.transfers.col.status}</th>
                  <th className="px-3 py-2 font-semibold">{t.transfers.col.shippedDate}</th>
                  <th className="px-3 py-2 font-semibold">{t.transfers.col.receivedDate}</th>
                  <th className="px-3 py-2 text-right font-semibold">{t.transfers.col.transitDays}</th>
                  <th className="px-3 py-2 text-right font-semibold">{t.transfers.col.shippedKg}</th>
                  <th className="px-3 py-2 text-right font-semibold">{t.transfers.col.receivedKg}</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map((l) => (
                  <tr key={l.transferId} className="border-t border-line even:bg-primary-soft">
                    <td className="min-w-44 px-3 py-2 align-top">
                      <MaterialCell code={l.materialCode} name={l.materialName} />
                    </td>
                    <td className="px-3 py-2 align-top">
                      <TransferStatus status={l.displayStatus}>
                        {l.longTransit && <span className="rounded-chip border border-warning/40 bg-warning-soft px-2 py-0.5 text-xs text-warning-soft-fg">{t.transfers.longTransit}</span>}
                      </TransferStatus>
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 align-top">{date(l.shippedDate)}</td>
                    <td className="whitespace-nowrap px-3 py-2 align-top">{date(l.receivedDate)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right align-top">{l.transitAgeDays === null ? '—' : fmt.int(l.transitAgeDays)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right align-top">{fmt.dec(l.shippedQtyKg, 3)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right align-top">{fmt.dec(l.receivedQtyKg, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </StickyTableFrame>
          </Card>
        </>
      )}
    </section>
  );
}
