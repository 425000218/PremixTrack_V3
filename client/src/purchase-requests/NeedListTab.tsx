// Tab "Danh sách cần mua" của Đề nghị mua (F08b, US-SUP-10, đặc tả 5.9): lọc trạng thái, nhà máy; tìm mã, tên NL, mã nhà máy; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10. Người có purchase-need.edit đổi trạng thái dòng CHỜ sang ĐÃ CHUYỂN hoặc BỎ (trạng thái cuối).
// "Đã chuyển" chỉ là nhãn: hệ thống KHÔNG tự tạo đề nghị mua. Lượng thiếu do server tính tới hết 28 ngày dự phóng + mức an toàn (Q-027).
// Chữ qua t, số và ngày giờ qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { countActiveFilters } from '../ui/filterCount';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { MATERIAL_CELL_WIDTH, MaterialCell } from '../position/positionUi';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, ALERT_WARN } from '../ui/styles';
import { held, heldError, heldLoadError, type Held } from './heldMessage';
import { changeNeedStatus, listNeeds, NEED_STATUSES, type NeedStatus, type NeedTargetStatus, type PurchaseNeed } from './purchaseNeedApi';
import { Button } from '../ui/Button';
import { Field, Select } from '../ui/Field';
import { Drawer } from '../ui/Drawer';
import { NeedDetail } from './DetailPanels';

const STATUS_CLASS: Record<NeedStatus, string> = {
  WAITING: 'border border-warning/40 bg-warning-soft text-warning-soft-fg',
  CONVERTED: 'border border-success/40 bg-success-soft text-success-soft-fg',
  DROPPED: 'border border-line-strong bg-surface-muted text-fg',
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
  const [detail, setDetail] = useState<PurchaseNeed | null>(null); // dòng đang mở ở panel chi tiết
  const tableRef = useRef<HTMLDivElement>(null);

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
    {
      key: 'materialCode',
      label: pr.col.materialCode,
      sortKey: 'materialCode',
      altSorts: [
        { sortKey: 'materialName', label: pr.col.materialNameShort },
        { sortKey: 'factoryCode', label: pr.col.factory },
      ],
      render: (r) => <MaterialCell name={r.materialName} code={r.materialCode} factory={r.factoryCode} factoryLabel={pr.col.factory} />,
      pin: MATERIAL_CELL_WIDTH,
    },
    { key: 'shortageKg', label: pr.needs.shortage, sortKey: 'shortageKg', render: (r) => fmt.dec(r.shortageKg, 3), className: 'text-right whitespace-nowrap' },
    { key: 'snapshotDate', label: pr.col.snapshotDate, sortKey: 'snapshotDate', render: (r) => fmt.date(r.snapshotDate, timeZone), className: 'whitespace-nowrap', minor: true },
    {
      key: 'status',
      locked: true,
      label: pr.col.status,
      sortKey: 'status',
      render: (r) => <span className={`whitespace-nowrap rounded-chip px-2 py-0.5 text-xs ${STATUS_CLASS[r.needStatus]}`}>{pr.needStatus[r.needStatus]}</span>,
    },
    { key: 'createdByName', label: pr.col.addedBy, render: (r) => r.createdByName, className: 'whitespace-nowrap', minor: true },
    { key: 'createdAt', label: pr.col.at, sortKey: 'createdAt', render: (r) => fmt.dateTime(r.createdAt, timeZone), className: 'whitespace-nowrap' },
    ...(canEdit
      ? [
          {
            key: 'actions',
            locked: true,
            label: '',
            render: (r: PurchaseNeed) =>
              r.needStatus === 'WAITING' ? (
                <Button size="sm" className="whitespace-nowrap" onClick={() => setChanging(r)}>{pr.changeStatus}</Button>
              ) : null,
          } satisfies Column<PurchaseNeed>,
        ]
      : []),
  ];

  const resetPage = () => setQuery((q) => ({ ...q, page: 1 }));
  const filterControls = (
    <>
      <Field label={pr.filter.status}>
        {(c) => (
          <Select {...c} value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }}>
          <option value="">{t.common.table.all}</option>
          {NEED_STATUSES.map((s) => (
            <option key={s} value={s}>
              {pr.needStatus[s]}
            </option>
          ))}
          </Select>
        )}
      </Field>
      <Field label={pr.filter.factory}>
        {(c) => (
          <Select {...c} value={factoryId} onChange={(e) => { setFactoryId(e.target.value); resetPage(); }}>
          <option value="">{t.common.table.all}</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
          </Select>
        )}
      </Field>
    </>
  );

  const filtered = query.search.trim() !== '' || status !== '' || factoryId !== '';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-fg-muted">{pr.needs.help}</p>
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error.msg(t)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{pr.retry}</Button>
        </div>
      )}
      <div ref={tableRef}>
      <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters({ search: query.search.trim(), status, factoryId }, ['search'])}
          columns={columns}
          rows={rows}
          wrap
          columnsId="purchase-needs"
          rowKey={(r) => r.needId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={pr.needs.searchPlaceholder}
          emptyText={error ? pr.emptyError : filtered ? pr.needs.emptyFiltered : pr.needs.empty}
          filters={filterControls}
          onRowClick={(r: PurchaseNeed) => setDetail(r)}
          selectedKey={detail ? detail.needId : null}
        />
      </div>
      {detail && (
        <Drawer
          title={pr.detail.needTitle(`${detail.factoryCode} · ${detail.materialCode}`)}
          subtitle={detail.materialName}
          size="md"
          onClose={() => setDetail(null)}
          restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${detail.needId}"]`)}
          footer={
            canEdit && detail.needStatus === 'WAITING' ? (
              <Button variant="primary" onClick={() => setChanging(detail)}>
                {pr.changeStatus}
              </Button>
            ) : undefined
          }
        >
          <NeedDetail need={detail} status={<span className={`whitespace-nowrap rounded-chip px-2 py-0.5 text-xs ${STATUS_CLASS[detail.needStatus]}`}>{pr.needStatus[detail.needStatus]}</span>} />
        </Drawer>
      )}
      {changing && (
        <ChangeNeedDialog
          need={changing}
          onClose={() => setChanging(null)}
          onSaved={(n) => {
            setChanging(null);
            setDetail(null); // dòng đã đổi: bỏ panel đang mở số cũ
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
          <label className="flex items-center gap-2 max-md:min-h-10">
            <input type="radio" className="accent-primary" name="need-status" value="CONVERTED" checked={status === 'CONVERTED'} onChange={() => setStatus('CONVERTED')} />
            {pr.needs.converted}
          </label>
          <label className="flex items-center gap-2 max-md:min-h-10">
            <input type="radio" className="accent-primary" name="need-status" value="DROPPED" checked={status === 'DROPPED'} onChange={() => setStatus('DROPPED')} />
            {pr.needs.dropped}
          </label>
        </fieldset>
        {dropping && (
          <p role="alert" className={ALERT_WARN}>
            {pr.needs.dropWarning}
          </p>
        )}
        <p className="text-xs text-fg-muted">{pr.needs.finalNote}</p>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{pr.close}</Button>
          <Button type="submit" variant={dropping ? 'danger' : 'primary'} loading={busy}>
            {busy ? pr.saving : dropping ? pr.needs.confirmDrop : pr.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
