// Màn hình chi tiết một TO (plan TASK-TO, US-TO-03): đầu trang (kho đi, kho đến, trạng thái tổng hợp) và các dòng
// nguyên liệu. Chỉ đọc. 404 và 403 báo rõ; 403 là TO ngoài phạm vi nhà máy được gán (BR-45).
import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import type { Messages } from '../i18n';
import { ALERT_ERROR, CARD } from '../ui/styles';
import { getTransfer, type TransferDetail } from './transferApi';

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
    <section className="flex flex-col gap-4">
      <Link to="/transfers" className="text-sm text-sky-700 hover:underline dark:text-sky-400">
        {t.transfers.detail.back}
      </Link>

      {loading && <p className="text-sm text-slate-500">{t.common.loading}</p>}

      {error && (
        <div role="alert" className={ALERT_ERROR}>
          {localizeApiMessage(error)}
        </div>
      )}

      {detail && (
        <>
          <header className={`${CARD} flex flex-col gap-2 p-4`}>
            <h1 className="text-xl font-semibold">{t.transfers.detail.title(detail.transferNumber)}</h1>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-slate-500">{t.transfers.col.fromFactory}</dt>
                <dd className="font-medium">{detail.fromFactoryCode}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t.transfers.col.toFactory}</dt>
                <dd className="font-medium">{detail.toFactoryCode}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t.transfers.detail.headStatus}</dt>
                <dd className="font-medium">{t.transfers.status[detail.displayStatus]}</dd>
              </div>
              <div>
                <dt className="text-slate-500">{t.transfers.detail.asOf}</dt>
                <dd className="font-medium">{date(detail.snapshotDate)}</dd>
              </div>
            </dl>
          </header>

          <div className={`${CARD} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2">{t.transfers.col.materialCode}</th>
                  <th className="px-3 py-2">{t.transfers.col.materialName}</th>
                  <th className="px-3 py-2">{t.transfers.col.status}</th>
                  <th className="px-3 py-2">{t.transfers.col.shippedDate}</th>
                  <th className="px-3 py-2">{t.transfers.col.receivedDate}</th>
                  <th className="px-3 py-2 text-right">{t.transfers.col.transitDays}</th>
                  <th className="px-3 py-2 text-right">{t.transfers.col.shippedKg}</th>
                  <th className="px-3 py-2 text-right">{t.transfers.col.receivedKg}</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map((l) => (
                  <tr key={l.transferId} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="px-3 py-2">{l.materialCode}</td>
                    <td className="px-3 py-2">{l.materialName}</td>
                    <td className="px-3 py-2">
                      {t.transfers.status[l.displayStatus]}
                      {l.longTransit && <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">{t.transfers.longTransit}</span>}
                    </td>
                    <td className="px-3 py-2">{date(l.shippedDate)}</td>
                    <td className="px-3 py-2">{date(l.receivedDate)}</td>
                    <td className="px-3 py-2 text-right">{l.transitAgeDays === null ? '—' : fmt.int(l.transitAgeDays)}</td>
                    <td className="px-3 py-2 text-right">{fmt.dec(l.shippedQtyKg, 3)}</td>
                    <td className="px-3 py-2 text-right">{fmt.dec(l.receivedQtyKg, 3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
