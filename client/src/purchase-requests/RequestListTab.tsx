// Tab "Danh sách đề nghị" của Đề nghị mua (F08, UF-08): lọc trạng thái, nhà máy, khoảng ngày tạo; tìm mã, số PO, NL; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10. Người có purchase-request.export chọn dòng để Xuất Excel; người có purchase-request.status
// đổi trạng thái đề nghị SENT (MATCHED cần số PO, hủy phải xác nhận). Lọc, cắt trang, phạm vi nhà máy do API xử lý.
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { formatDate } from '../position/positionUi';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { exportRequests, listRequests, REQUEST_STATUSES, type PurchaseRequest, type RequestStatus } from './purchaseRequestApi';
import { ChangeStatusDialog, errorText } from './RequestDialogs';

const NUMBER = new Intl.NumberFormat('en-US');
export const STATUS_LABEL: Record<RequestStatus, string> = { SENT: 'Đã gửi (SENT)', MATCHED: 'Đã có PO (MATCHED)', EXPIRED: 'Hết hạn (EXPIRED)', CANCELLED: 'Đã hủy (CANCELLED)' };
const STATUS_CLASS: Record<RequestStatus, string> = {
  SENT: 'bg-sky-50 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300',
  MATCHED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  EXPIRED: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  CANCELLED: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
};

export function RequestListTab({
  canStatus,
  canExport,
  reloadToken,
  onNotice,
}: {
  canStatus: boolean;
  canExport: boolean;
  /** Đổi giá trị này để tải lại danh sách (vừa tạo đề nghị ở tab Gợi ý). */
  reloadToken: number;
  onNotice(message: string): void;
}) {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'createdAt', order: 'desc' });
  const [status, setStatus] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<PurchaseRequest[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [picked, setPicked] = useState<Map<number, string>>(new Map());
  const [changing, setChanging] = useState<PurchaseRequest | null>(null);
  const [exporting, setExporting] = useState(false);

  const queryString = useMemo(() => toQueryString(query, { status, factoryId, dateFrom, dateTo }), [query, status, factoryId, dateFrom, dateTo]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listRequests(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : 'Không tải được danh sách đề nghị');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey, reloadToken]);

  function toggle(r: PurchaseRequest, on: boolean) {
    setExportError(null);
    setPicked((cur) => {
      const next = new Map(cur);
      if (on) next.set(r.requestId, r.requestCode);
      else next.delete(r.requestId);
      return next;
    });
  }

  async function doExport() {
    setExportError(null);
    setExporting(true);
    try {
      const name = await exportRequests([...picked.keys()]);
      onNotice(`Đã xuất ${picked.size} đề nghị ra file ${name}`);
    } catch (err) {
      setExportError(errorText(err, 'Không xuất được file'));
    } finally {
      setExporting(false);
    }
  }

  const columns: Column<PurchaseRequest>[] = [
    ...(canExport
      ? [
          {
            key: 'pick',
            label: 'Chọn',
            render: (r: PurchaseRequest) => (
              <input type="checkbox" aria-label={`Chọn ${r.requestCode}`} checked={picked.has(r.requestId)} onChange={(e) => toggle(r, e.target.checked)} />
            ),
          } satisfies Column<PurchaseRequest>,
        ]
      : []),
    { key: 'requestCode', label: 'Mã đề nghị', sortKey: 'requestCode', render: (r) => <span className="font-mono">{r.requestCode}</span> },
    { key: 'requestDate', label: 'Ngày tạo', sortKey: 'requestDate', render: (r) => formatDate(r.requestDate) },
    { key: 'factoryCode', label: 'Nhà máy', sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'supplierName', label: 'NCC', sortKey: 'supplierName', render: (r) => r.supplierName ?? <span className="text-slate-400">—</span> },
    { key: 'requestedQtyKg', label: 'Số kg', sortKey: 'requestedQtyKg', render: (r) => NUMBER.format(r.requestedQtyKg), className: 'text-right' },
    { key: 'needByDate', label: 'Ngày cần', sortKey: 'needByDate', render: (r) => formatDate(r.needByDate) },
    {
      key: 'status',
      label: 'Trạng thái',
      sortKey: 'status',
      render: (r) => <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${STATUS_CLASS[r.requestStatus]}`}>{STATUS_LABEL[r.requestStatus]}</span>,
    },
    { key: 'matchedPoNumber', label: 'Số PO', render: (r) => r.matchedPoNumber ?? <span className="text-slate-400">—</span> },
    { key: 'createdByName', label: 'Người tạo', render: (r) => r.createdByName },
    ...(canStatus
      ? [
          {
            key: 'actions',
            label: '',
            render: (r: PurchaseRequest) =>
              r.requestStatus === 'SENT' ? (
                <button type="button" className={BUTTON} onClick={() => setChanging(r)}>
                  Đổi trạng thái
                </button>
              ) : null,
          } satisfies Column<PurchaseRequest>,
        ]
      : []),
  ];

  const selectClass = `${INPUT} w-auto`;
  const resetPage = () => setQuery((q) => ({ ...q, page: 1 }));
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        Trạng thái
        <select className={selectClass} value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }}>
          <option value="">Tất cả</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nhà máy
        <select className={selectClass} value={factoryId} onChange={(e) => { setFactoryId(e.target.value); resetPage(); }}>
          <option value="">Tất cả</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Từ ngày
        <input className={selectClass} type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => { setDateFrom(e.target.value); resetPage(); }} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Đến ngày
        <input className={selectClass} type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => { setDateTo(e.target.value); resetPage(); }} />
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || status !== '' || factoryId !== '' || dateFrom !== '' || dateTo !== '';
  return (
    <div className="flex flex-col gap-3">
      {canExport && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BUTTON_PRIMARY} disabled={picked.size === 0 || exporting} onClick={doExport}>
            {exporting ? 'Đang xuất…' : `Xuất Excel (${picked.size})`}
          </button>
          <button type="button" className={BUTTON} disabled={rows.length === 0} onClick={() => setPicked((cur) => new Map([...cur, ...rows.map((r) => [r.requestId, r.requestCode] as const)]))}>
            Chọn các dòng của trang
          </button>
          <button type="button" className={BUTTON} disabled={picked.size === 0} onClick={() => setPicked(new Map())}>
            Bỏ chọn
          </button>
        </div>
      )}
      {exportError && (
        <div role="alert" className={ALERT_ERROR}>
          {exportError}
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}
      <div className={CARD}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.requestId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder="Tìm mã đề nghị, số PO, mã hoặc tên NL"
          emptyText={error ? 'Không tải được dữ liệu' : filtered ? 'Không có đề nghị nào khớp bộ lọc' : 'Chưa có đề nghị mua nào'}
          filters={filterControls}
        />
      </div>
      {changing && (
        <ChangeStatusDialog
          request={changing}
          onClose={() => setChanging(null)}
          onSaved={(r) => {
            setChanging(null);
            onNotice(`Đã đổi ${r.requestCode} sang ${r.requestStatus}${r.matchedPoNumber ? ` (PO ${r.matchedPoNumber})` : ''}`);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
