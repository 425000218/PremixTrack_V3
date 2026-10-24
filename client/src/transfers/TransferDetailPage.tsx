// Màn hình chi tiết một TO (plan TASK-TO, US-TO-03): đầu trang (kho đi, kho đến, trạng thái tổng hợp) và các dòng
// nguyên liệu. Chỉ đọc. 404 và 403 báo rõ; 403 là TO ngoài phạm vi nhà máy được gán (BR-45).
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { ALERT_ERROR, CARD } from '../ui/styles';
import { formatDate } from './TransferListPage';
import { getTransfer, type LineDisplayStatus, type TransferDetail, type TransferDisplayStatus } from './transferApi';

const HEAD_STATUS_LABEL: Record<TransferDisplayStatus, string> = {
  NOT_SHIPPED: 'Chưa xuất',
  IN_TRANSIT: 'Đang đi đường',
  RECEIVED: 'Đã nhận',
  PARTIAL: 'Một phần',
};
const LINE_STATUS_LABEL: Record<LineDisplayStatus, string> = { NOT_SHIPPED: 'Chưa xuất', IN_TRANSIT: 'Đang đi đường', RECEIVED: 'Đã nhận' };
const NUMBER = new Intl.NumberFormat('en-US');

function errorText(err: unknown): string {
  if (err instanceof ApiError && err.status === 404) return 'Không tìm thấy TO';
  if (err instanceof ApiError && err.status === 403) return 'TO này không thuộc nhà máy được gán cho tài khoản của bạn';
  return err instanceof ApiError ? err.message : 'Không tải được chi tiết TO';
}

export function TransferDetailPage() {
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
        setError(errorText(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [transferNumber]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/transfers" className="text-sm text-sky-700 hover:underline dark:text-sky-400">
        ← Danh sách TO
      </Link>

      {loading && <p className="text-sm text-slate-500">Đang tải…</p>}

      {error && (
        <div role="alert" className={ALERT_ERROR}>
          {error}
        </div>
      )}

      {detail && (
        <>
          <header className={`${CARD} flex flex-col gap-2 p-4`}>
            <h1 className="text-xl font-semibold">TO {detail.transferNumber}</h1>
            <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
              <div>
                <dt className="text-slate-500">Kho đi</dt>
                <dd className="font-medium">{detail.fromFactoryCode}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Kho đến</dt>
                <dd className="font-medium">{detail.toFactoryCode}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Trạng thái tổng hợp</dt>
                <dd className="font-medium">{HEAD_STATUS_LABEL[detail.displayStatus]}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Tính đến ngày chốt</dt>
                <dd className="font-medium">{formatDate(detail.snapshotDate)}</dd>
              </div>
            </dl>
          </header>

          <div className={`${CARD} overflow-x-auto`}>
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left dark:bg-slate-800">
                <tr>
                  <th className="px-3 py-2">Mã NL</th>
                  <th className="px-3 py-2">Tên nguyên liệu</th>
                  <th className="px-3 py-2">Trạng thái</th>
                  <th className="px-3 py-2">Ngày xuất</th>
                  <th className="px-3 py-2">Ngày nhận</th>
                  <th className="px-3 py-2 text-right">Số ngày đi đường</th>
                  <th className="px-3 py-2 text-right">Kg xuất</th>
                  <th className="px-3 py-2 text-right">Kg đã nhập kho</th>
                </tr>
              </thead>
              <tbody>
                {detail.lines.map((l) => (
                  <tr key={l.transferId} className="border-t border-slate-200 dark:border-slate-800">
                    <td className="px-3 py-2">{l.materialCode}</td>
                    <td className="px-3 py-2">{l.materialName}</td>
                    <td className="px-3 py-2">
                      {LINE_STATUS_LABEL[l.displayStatus]}
                      {l.longTransit && <span className="ml-2 rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-300">Đi đường lâu</span>}
                    </td>
                    <td className="px-3 py-2">{formatDate(l.shippedDate)}</td>
                    <td className="px-3 py-2">{formatDate(l.receivedDate)}</td>
                    <td className="px-3 py-2 text-right">{l.transitAgeDays === null ? '—' : NUMBER.format(l.transitAgeDays)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(l.shippedQtyKg)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(l.postedQtyKg)}</td>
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
