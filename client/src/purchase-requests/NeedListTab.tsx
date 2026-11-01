// Tab "Danh sách cần mua" của Đề nghị mua (F08b, US-SUP-10, đặc tả 5.9): lọc trạng thái, nhà máy; tìm mã, tên NL, mã nhà máy; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10. Người có purchase-need.edit đổi trạng thái dòng CHỜ sang ĐÃ CHUYỂN hoặc BỎ (trạng thái cuối).
// "Đã chuyển" chỉ là nhãn: hệ thống KHÔNG tự tạo đề nghị mua. Lượng thiếu do server tính tới hết 28 ngày dự phóng + mức an toàn (Q-027).
// Chữ qua t, số và ngày giờ qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { held, heldError, heldLoadError, type Held } from './heldMessage';
import { changeNeedStatus, listNeeds, NEED_STATUSES, type NeedStatus, type NeedTargetStatus, type PurchaseNeed } from './purchaseNeedApi';

const STATUS_CLASS: Record<NeedStatus, string> = {
  WAITING: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  CONVERTED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  DROPPED: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
};

export function NeedListTab({ canEdit, reloadToken, onNotice }: { canEdit: boolean; reloadToken: number; onNotice(message: Held): void }) {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const pr = t.purchaseRequests;
  const timeZone = user?.timeZone ?? 'UTC'; // màn hình nằm sau RouteGuards nên user luôn có
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'createdAt', order: 'desc' });
  const [status, setStatus] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<PurchaseNeed[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Held | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [changing, setChanging] = useState<PurchaseNeed | null>(null);

  const queryString = useMemo(() => toQueryString(query, { status, factoryId }), [query, status, factoryId]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listNeeds(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(heldLoadError(err, (m) => m.purchaseRequests.needs.loadError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey, reloadToken]);

  const columns: Column<PurchaseNeed>[] = [
    { key: 'factoryCode', label: pr.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: pr.col.materialCode, sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: pr.col.materialName, sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'shortageKg', label: pr.needs.shortage, sortKey: 'shortageKg', render: (r) => fmt.dec(r.shortageKg, 3), className: 'text-right' },
    { key: 'snapshotDate', label: pr.col.snapshotDate, sortKey: 'snapshotDate', render: (r) => fmt.date(r.snapshotDate, timeZone) },
    {
      key: 'status',
      label: pr.col.status,
      sortKey: 'status',
      render: (r) => <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${STATUS_CLASS[r.needStatus]}`}>{pr.needStatus[r.needStatus]}</span>,
    },
    { key: 'createdByName', label: pr.col.addedBy, render: (r) => r.createdByName },
    { key: 'createdAt', label: pr.col.at, sortKey: 'createdAt', render: (r) => fmt.dateTime(r.createdAt, timeZone) },
    ...(canEdit
      ? [
          {
            key: 'actions',
            label: '',
            render: (r: PurchaseNeed) =>
              r.needStatus === 'WAITING' ? (
                <button type="button" className={BUTTON} onClick={() => setChanging(r)}>
                  {pr.changeStatus}
                </button>
              ) : null,
          } satisfies Column<PurchaseNeed>,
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
          {NEED_STATUSES.map((s) => (
            <option key={s} value={s}>
              {pr.needStatus[s]}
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
    </>
  );

  const filtered = query.search.trim() !== '' || status !== '' || factoryId !== '';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">{pr.needs.help}</p>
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
          rowKey={(r) => r.needId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={pr.needs.searchPlaceholder}
          emptyText={error ? pr.emptyError : filtered ? pr.needs.emptyFiltered : pr.needs.empty}
          filters={filterControls}
        />
      </div>
      {changing && (
        <ChangeNeedDialog
          need={changing}
          onClose={() => setChanging(null)}
          onSaved={(n) => {
            setChanging(null);
            onNotice(held((m) => m.purchaseRequests.needs.changed(n.factoryCode, n.materialCode, m.purchaseRequests.needStatus[n.needStatus])));
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}

function ChangeNeedDialog({ need, onClose, onSaved }: { need: PurchaseNeed; onClose(): void; onSaved(need: PurchaseNeed): void }) {
  const { t, fmt } = useI18n();
  const pr = t.purchaseRequests;
  const [status, setStatus] = useState<NeedTargetStatus>('CONVERTED');
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      onSaved(await changeNeedStatus(need.needId, status));
    } catch (err) {
      setError(heldError(err, (m) => m.purchaseRequests.statusChangeError));
    } finally {
      setBusy(false);
    }
  }

  const dropping = status === 'DROPPED';
  return (
    <Dialog title={pr.needs.dialogTitle} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          <strong>{need.factoryCode}</strong> · {need.materialCode} — {need.materialName}
          {pr.needs.dialogBefore}
          <strong>{fmt.dec(need.shortageKg, 3)} kg</strong>
        </p>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1">{pr.moveTo}</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="need-status" value="CONVERTED" checked={status === 'CONVERTED'} onChange={() => setStatus('CONVERTED')} />
            {pr.needs.converted}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="need-status" value="DROPPED" checked={status === 'DROPPED'} onChange={() => setStatus('DROPPED')} />
            {pr.needs.dropped}
          </label>
        </fieldset>
        {dropping && (
          <p role="alert" className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
            {pr.needs.dropWarning}
          </p>
        )}
        <p className="text-xs text-slate-600 dark:text-slate-400">{pr.needs.finalNote}</p>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {pr.close}
          </button>
          <button type="submit" className={dropping ? BUTTON_DANGER : BUTTON_PRIMARY} disabled={busy}>
            {busy ? pr.saving : dropping ? pr.needs.confirmDrop : pr.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
