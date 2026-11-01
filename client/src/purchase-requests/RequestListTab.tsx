// Tab "Danh sách đề nghị" của Đề nghị mua (F08, UF-08): lọc trạng thái, nhà máy, khoảng ngày tạo; tìm mã, số PO, NL; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10. Người có purchase-request.export chọn dòng để Xuất Excel; người có purchase-request.status
// đổi trạng thái đề nghị SENT (MATCHED cần số PO, hủy phải xác nhận). Lọc, cắt trang, phạm vi nhà máy do API xử lý.
// Chữ qua t, số và ngày qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { held, heldError, heldLoadError, type Held } from './heldMessage';
import { exportRequests, listRequests, REQUEST_STATUSES, type PurchaseRequest, type RequestStatus } from './purchaseRequestApi';
import { ChangeStatusDialog } from './RequestDialogs';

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
  onNotice(message: Held): void;
}) {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const pr = t.purchaseRequests;
  const timeZone = user?.timeZone ?? 'UTC'; // màn hình nằm sau RouteGuards nên user luôn có
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'createdAt', order: 'desc' });
  const [status, setStatus] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<PurchaseRequest[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Held | null>(null);
  const [exportError, setExportError] = useState<Held | null>(null);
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
        setError(heldLoadError(err, (m) => m.purchaseRequests.list.loadError));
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
    const count = picked.size;
    try {
      const name = await exportRequests([...picked.keys()]);
      onNotice(held((m) => m.purchaseRequests.page.exported(fmt.int(count), name)));
    } catch (err) {
      setExportError(heldError(err, (m) => m.purchaseRequests.page.exportError));
    } finally {
      setExporting(false);
    }
  }

  const columns: Column<PurchaseRequest>[] = [
    ...(canExport
      ? [
          {
            key: 'pick',
            label: pr.choose,
            render: (r: PurchaseRequest) => (
              <input type="checkbox" aria-label={pr.chooseRow(r.requestCode)} checked={picked.has(r.requestId)} onChange={(e) => toggle(r, e.target.checked)} />
            ),
          } satisfies Column<PurchaseRequest>,
        ]
      : []),
    { key: 'requestCode', label: pr.list.code, sortKey: 'requestCode', render: (r) => <span className="font-mono">{r.requestCode}</span> },
    { key: 'requestDate', label: pr.list.createdDate, sortKey: 'requestDate', render: (r) => fmt.date(r.requestDate, timeZone) },
    { key: 'factoryCode', label: pr.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: pr.col.materialCode, sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: pr.col.materialName, sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'supplierName', label: pr.col.supplier, sortKey: 'supplierName', render: (r) => r.supplierName ?? <span className="text-slate-400">—</span> },
    { key: 'requestedQtyKg', label: pr.list.kg, sortKey: 'requestedQtyKg', render: (r) => fmt.dec(r.requestedQtyKg, 3), className: 'text-right' },
    { key: 'needByDate', label: pr.list.needBy, sortKey: 'needByDate', render: (r) => fmt.date(r.needByDate, timeZone) },
    {
      key: 'status',
      label: pr.col.status,
      sortKey: 'status',
      render: (r) => <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${STATUS_CLASS[r.requestStatus]}`}>{pr.requestStatus[r.requestStatus]}</span>,
    },
    { key: 'matchedPoNumber', label: pr.col.poNumber, render: (r) => r.matchedPoNumber ?? <span className="text-slate-400">—</span> },
    { key: 'createdByName', label: pr.col.createdBy, render: (r) => r.createdByName },
    ...(canStatus
      ? [
          {
            key: 'actions',
            label: '',
            render: (r: PurchaseRequest) =>
              r.requestStatus === 'SENT' ? (
                <button type="button" className={BUTTON} onClick={() => setChanging(r)}>
                  {pr.changeStatus}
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
        {pr.filter.status}
        <select className={selectClass} value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }}>
          <option value="">{t.common.table.all}</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {pr.requestStatus[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {pr.filter.factory}
        <select className={selectClass} value={factoryId} onChange={(e) => { setFactoryId(e.target.value); resetPage(); }}>
          <option value="">{t.common.table.all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {pr.filter.from}
        <input className={selectClass} type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => { setDateFrom(e.target.value); resetPage(); }} />
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {pr.filter.to}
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
            {exporting ? pr.list.exporting : pr.list.exportButton(fmt.int(picked.size))}
          </button>
          <button type="button" className={BUTTON} disabled={rows.length === 0} onClick={() => setPicked((cur) => new Map([...cur, ...rows.map((r) => [r.requestId, r.requestCode] as const)]))}>
            {pr.selectPage}
          </button>
          <button type="button" className={BUTTON} disabled={picked.size === 0} onClick={() => setPicked(new Map())}>
            {pr.clearSelection}
          </button>
        </div>
      )}
      {exportError && (
        <div role="alert" className={ALERT_ERROR}>
          {exportError.msg(t)}
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error.msg(t)}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {pr.retry}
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
          searchPlaceholder={pr.list.searchPlaceholder}
          emptyText={error ? pr.emptyError : filtered ? pr.list.emptyFiltered : pr.list.empty}
          filters={filterControls}
        />
      </div>
      {changing && (
        <ChangeStatusDialog
          request={changing}
          onClose={() => setChanging(null)}
          onSaved={(r) => {
            setChanging(null);
            onNotice(held((m) => m.purchaseRequests.list.changed(r.requestCode, r.requestStatus, r.matchedPoNumber)));
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
