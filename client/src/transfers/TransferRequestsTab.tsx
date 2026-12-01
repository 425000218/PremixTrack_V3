// Tab "Đề nghị điều chuyển" của màn Điều chuyển (F09, US-SUP-13, UF-17): danh sách đủ phân trang Tất cả / 50 / 20 / 10, sắp xếp, lọc (trạng thái,
// nhà máy cho, nhà máy nhận), tìm (mã đề nghị, nguyên liệu), chọn cột. Bấm dòng mở panel chi tiết có dòng thời gian (AC-SUP-14.25); đề nghị SENT hiện thêm TO
// gợi ý khớp (chỉ là gợi ý, người dùng bấm xác nhận thì mới chuyển MATCHED kèm số TO, AC-SUP-13.7). Dòng SENT có Hủy, Đồng ý; Khớp TO, Hết hạn ở menu phụ (Q-113).
// Nút thao tác và xuất Excel chỉ hiện khi có quyền VÀ phạm vi ALL (AC-SUP-13.10, AC-SUP-14.6); server vẫn kiểm lại từng API (G5). Lọc, cắt trang, phạm vi nhà máy do API xử lý (AC-SUP-13.9). Chữ qua t, số và ngày qua fmt.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { held, heldError, heldLoadError, type Held } from '../purchase-requests/heldMessage';
import { DetailList, type DetailItem } from '../purchase-requests/DetailPanels';
import { RowMenu } from '../imports/RowMenu';
import { transfersSearchPath } from '../position/pairLinks';
import { Button } from '../ui/Button';
import { countActiveFilters } from '../ui/filterCount';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Drawer } from '../ui/Drawer';
import { Field, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_OK, ALERT_WARN, FOCUS_RING } from '../ui/styles';
import { ApproveTransferDialog } from './TransferApproveDialog';
import { ChangeTransferStatusDialog } from './TransferRequestDialogs';
import { TransferTimeline } from './TransferTimeline';
import { StatusChip } from './transferRequestUi';
import {
  changeTransferRequestStatus,
  exportTransferRequests,
  listMatchCandidates,
  listTransferRequests,
  TRANSFER_REQUEST_STATUSES,
  type MatchCandidate,
  type TransferRequest,
  type TransferRequestListMeta,
  type TransferTargetStatus,
} from './transferRequestApi';
import { canChangeTransferRequestStatus, canExportTransferRequests, highlightFromUrl, requestFiltersFromUrl, requestListFilters, sentRowActions } from './transferRequestLogic';

/** Hủy, Đồng ý và menu phụ của một dòng SENT (AC-SUP-14.3, .14, Q-113). Nút khóa nêu lý do ở title và ở dải cảnh báo đầu bảng. */
function SentActions({ request: r, erpWriteConfigured, inRow = false, onApprove, onAction }: { request: TransferRequest; erpWriteConfigured: boolean; inRow?: boolean; onApprove(): void; onAction(target: TransferTargetStatus): void }) {
  const { t } = useI18n();
  const l = t.transferRequests.list;
  const a = sentRowActions(r, true, erpWriteConfigured);
  // Trong bảng, dưới 1536 px cụm nút xếp hai hàng để Đồng ý không bị cắt ở màn 1280 px.
  return (
    <div className={`flex flex-wrap items-center justify-end gap-1 whitespace-nowrap ${inRow ? 'max-2xl:w-28' : ''}`}>
      <Button size="sm" disabled={a.closeLocked} title={a.closeLocked ? l.closeLocked : undefined} aria-label={l.cancelAria(r.requestCode)} onClick={() => onAction('CANCELLED')}>
        {l.cancel}
      </Button>
      <Button size="sm" variant="primary" disabled={a.approveLocked} title={a.approveLocked ? l.approveLocked : undefined} aria-label={l.approveAria(r.requestCode)} onClick={onApprove}>
        {l.approve}
      </Button>
      <RowMenu
        label={l.more(r.requestCode)}
        items={[
          { key: 'match', label: l.matchTo, onSelect: () => onAction('MATCHED') },
          { key: 'expire', label: l.expire, disabled: a.closeLocked, hint: a.closeLocked ? l.closeLocked : undefined, onSelect: () => onAction('EXPIRED') },
        ]}
      />
    </div>
  );
}

/** Ứng viên TO khớp của một đề nghị SENT (BR-65): chỉ gợi ý; "Xác nhận khớp" mới đổi trạng thái. */
function Candidates({ request, canConfirm, onConfirmed }: { request: TransferRequest; canConfirm: boolean; onConfirmed(r: TransferRequest): void }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const d = t.transferRequests.detail;
  const timeZone = user?.timeZone ?? 'UTC';
  const [list, setList] = useState<MatchCandidate[] | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<Held | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    setList(null);
    listMatchCandidates(request.transferRequestId, controller.signal)
      .then((rows) => {
        setList(rows);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setState('error');
      });
    return () => controller.abort();
  }, [request.transferRequestId]);

  async function confirm(c: MatchCandidate) {
    setError(null);
    setBusy(c.transferNumber);
    try {
      onConfirmed(await changeTransferRequestStatus(request.transferRequestId, 'MATCHED', c.transferNumber));
    } catch (err) {
      setError(heldError(err, (m) => m.transferRequests.dialog.error));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-2" aria-label={d.candidatesTitle}>
      <h3 className="text-sm font-semibold text-primary">{d.candidatesTitle}</h3>
      <p className="text-xs text-fg-muted">{d.candidatesNote}</p>
      {state === 'loading' && <p className="text-sm text-fg-muted">{d.candidatesLoading}</p>}
      {state === 'error' && <p className="text-sm text-fg-muted">{d.candidatesError}</p>}
      {state === 'ready' && list?.length === 0 && <p className="text-sm text-fg-muted">{d.candidatesEmpty}</p>}
      {error && (
        <p role="alert" className={ALERT_ERROR}>
          {error.msg(t)}
        </p>
      )}
      {list && list.length > 0 && (
        <ul className="flex flex-col divide-y divide-line rounded-card border border-line">
          {list.map((c) => (
            <li key={c.transferId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
              <div className="flex min-w-0 flex-col">
                <Link className={`w-fit rounded font-medium text-primary hover:underline ${FOCUS_RING}`} to={`/transfers/${encodeURIComponent(c.transferNumber)}`} aria-label={d.openTo(c.transferNumber)}>
                  {c.transferNumber}
                </Link>
                <span className="text-xs text-fg-muted">
                  {c.shippedDate ? d.candShipped(fmt.dec(c.shippedQtyKg, 3), fmt.date(c.shippedDate, timeZone)) : d.candNotShipped} · {d.candSnapshot(fmt.date(c.batchSnapshotDate, timeZone))}
                </span>
              </div>
              {canConfirm && (
                <Button size="sm" variant="primary" loading={busy === c.transferNumber} disabled={busy !== null} aria-label={d.confirmMatchAria(c.transferNumber, request.requestCode)} onClick={() => confirm(c)}>
                  {d.confirmMatch}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function RequestDetail({ request: r, canConfirm, onConfirmed, reloadKey }: { request: TransferRequest; canConfirm: boolean; onConfirmed(r: TransferRequest): void; reloadKey: number }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const d = t.transferRequests.detail;
  const timeZone = user?.timeZone ?? 'UTC';
  const dash = <span className="text-fg-muted">—</span>;
  const items: DetailItem[] = [
    { label: d.code, value: <span className="font-mono">{r.requestCode}</span> },
    { label: t.transferRequests.col.status, value: <StatusChip status={r.requestStatus} /> },
    { label: d.from, value: r.fromFactoryName ? `${r.fromFactoryCode} — ${r.fromFactoryName}` : r.fromFactoryCode },
    { label: d.to, value: r.toFactoryName ? `${r.toFactoryCode} — ${r.toFactoryName}` : r.toFactoryCode },
    { label: d.materialCode, value: <span className="font-mono">{r.materialCode}</span> },
    { label: d.materialName, value: r.materialName },
    { label: d.kg, value: fmt.int(r.requestedQtyKg) },
    { label: d.needBy, value: fmt.date(r.needByDate, timeZone) },
    { label: d.createdDate, value: fmt.date(r.requestDate, timeZone) },
    { label: d.createdBy, value: r.createdByName },
    { label: d.createdAt, value: fmt.dateTime(r.createdAt, timeZone) },
    { label: d.plannedShip, value: r.plannedShipDate ? fmt.date(r.plannedShipDate, timeZone) : dash },
    {
      label: d.matchedTo,
      value: r.matchedTransferNumber ? (
        <Link className={`rounded text-primary hover:underline ${FOCUS_RING}`} to={`/transfers/${encodeURIComponent(r.matchedTransferNumber)}`} aria-label={d.openTo(r.matchedTransferNumber)}>
          {r.matchedTransferNumber}
        </Link>
      ) : (
        dash
      ),
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      <DetailList items={items} />
      <TransferTimeline transferRequestId={r.transferRequestId} reloadKey={reloadKey} />
      {r.requestStatus === 'SENT' && <Candidates request={r} canConfirm={canConfirm} onConfirmed={onConfirmed} />}
    </div>
  );
}

export function TransferRequestsTab() {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const tr = t.transferRequests;
  const timeZone = user?.timeZone ?? 'UTC';
  const canStatus = canChangeTransferRequestStatus(user);
  const canExport = canExportTransferRequests(user);
  const [params, setParams] = useSearchParams();
  const initial = useMemo(() => requestFiltersFromUrl(params), []); // eslint-disable-line react-hooks/exhaustive-deps -- chỉ đọc lúc mở tab; đổi bộ lọc sau đó nằm trong state
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'requestCode', order: 'desc' });
  const [status, setStatus] = useState(initial.status);
  const [fromFactoryId, setFromFactoryId] = useState('');
  const [toFactoryId, setToFactoryId] = useState('');
  const [pair, setPair] = useState({ factoryId: initial.factoryId, materialId: initial.materialId });
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<TransferRequest[]>([]);
  const [meta, setMeta] = useState<TransferRequestListMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Held | null>(null);
  const [notice, setNotice] = useState<Held | null>(null);
  const [exportError, setExportError] = useState<Held | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [picked, setPicked] = useState<Map<number, string>>(new Map());
  const [changing, setChanging] = useState<{ request: TransferRequest; target: TransferTargetStatus } | null>(null);
  const [approving, setApproving] = useState<TransferRequest | null>(null);
  const [highlightId] = useState(() => highlightFromUrl(params)); // dòng vừa tạo từ chi tiết cặp (AC-SUP-14.1)
  const highlightDone = useRef(false);
  const [exporting, setExporting] = useState(false);
  const [detail, setDetail] = useState<TransferRequest | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);

  const queryString = useMemo(
    () => toQueryString(query, requestListFilters({ status, fromFactoryId, toFactoryId, pair })),
    [query, status, fromFactoryId, toFactoryId, pair],
  );

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listTransferRequests(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(heldLoadError(err, (m) => m.transferRequests.list.loadError));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  // Panel đang mở theo dòng mới nhất sau khi tải lại: đề nghị vừa đổi trạng thái thì nút trong panel đổi theo.
  useEffect(() => {
    setDetail((cur) => (cur ? (rows.find((r) => r.transferRequestId === cur.transferRequestId) ?? cur) : cur));
  }, [rows]);

  // Dòng vừa tạo: cuộn tới và đưa tiêu điểm vào đúng dòng một lần; bỏ tham số khỏi URL để F5 không làm nổi lại.
  useEffect(() => {
    if (highlightId === null || highlightDone.current || !rows.some((r) => r.transferRequestId === highlightId)) return;
    highlightDone.current = true;
    const row = tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${highlightId}"]`);
    row?.scrollIntoView({ block: 'center' });
    row?.focus({ preventScroll: true });
    const next = new URLSearchParams(params);
    next.delete('highlight');
    setParams(next, { replace: true });
  }, [rows, highlightId, params, setParams]);
  const highlighted = highlightId === null ? undefined : rows.find((r) => r.transferRequestId === highlightId);

  function toggle(r: TransferRequest, on: boolean) {
    setExportError(null);
    setPicked((cur) => {
      const next = new Map(cur);
      if (on) next.set(r.transferRequestId, r.requestCode);
      else next.delete(r.transferRequestId);
      return next;
    });
  }

  async function doExport() {
    setExportError(null);
    setExporting(true);
    const count = picked.size;
    try {
      const name = await exportTransferRequests([...picked.keys()]);
      setNotice(held((m) => m.transferRequests.page.exported(fmt.int(count), name)));
    } catch (err) {
      setExportError(heldError(err, (m) => m.transferRequests.page.exportError));
    } finally {
      setExporting(false);
    }
  }

  function changed(r: TransferRequest) {
    setChanging(null);
    setDetail(null); // đề nghị đã đổi: bỏ panel đang mở số cũ
    setNotice(held((m) => m.transferRequests.page.changed(r.requestCode, m.transferRequests.status[r.requestStatus] ?? r.requestStatus, r.matchedTransferNumber)));
    setReloadKey((k) => k + 1);
  }

  /** Đồng ý thành công: hộp vẫn mở để hiện số TO, danh sách phía sau tải lại ngay (AC-SUP-14.2). */
  function approved() {
    setDetail(null);
    setReloadKey((k) => k + 1);
  }

  /** Thao tác lỗi nhưng dữ liệu có thể đã đổi (409, nhật ký lần gửi): tải lại danh sách và dòng thời gian đang mở. */
  const stale = () => setReloadKey((k) => k + 1);

  function clearPair() {
    setPair({ factoryId: '', materialId: '' });
    const next = new URLSearchParams(params);
    next.delete('factoryId');
    next.delete('materialId');
    setParams(next, { replace: true });
    setQuery((q) => ({ ...q, page: 1 }));
  }

  const resetPage = () => setQuery((q) => ({ ...q, page: 1 }));
  const erpWriteConfigured = meta?.erpWriteConfigured === true;
  const columns: Column<TransferRequest>[] = [
    ...(canExport
      ? [
          {
            key: 'pick',
            label: tr.list.choose,
            locked: true,
            render: (r: TransferRequest) => (
              <label className="flex size-6 items-center justify-center max-md:-m-2 max-md:size-10">
                <input type="checkbox" className="size-4 accent-primary" aria-label={tr.list.chooseRow(r.requestCode)} checked={picked.has(r.transferRequestId)} onChange={(e) => toggle(r, e.target.checked)} />
              </label>
            ),
          } satisfies Column<TransferRequest>,
        ]
      : []),
    {
      key: 'requestCode',
      label: tr.col.code,
      sortKey: 'requestCode',
      altSorts: [{ sortKey: 'requestDate', label: tr.detail.createdDate }],
      pin: 150,
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-mono">{r.requestCode}</span>
          <span className="text-xs text-fg-muted">{fmt.date(r.requestDate, timeZone)}</span>
        </div>
      ),
    },
    {
      key: 'route',
      label: tr.col.route,
      sortKey: 'fromFactoryCode',
      altSorts: [{ sortKey: 'toFactoryCode', label: tr.list.filterTo }],
      render: (r) => (
        <span className="whitespace-nowrap" title={`${tr.list.filterFrom}: ${r.fromFactoryCode} → ${tr.list.filterTo}: ${r.toFactoryCode}`}>
          {r.fromFactoryCode} → {r.toFactoryCode}
        </span>
      ),
    },
    {
      key: 'materialCode',
      label: tr.col.material,
      sortKey: 'materialCode',
      altSorts: [{ sortKey: 'materialName', label: tr.detail.materialName }],
      render: (r) => (
        <div className="flex max-w-36 flex-col" title={`${r.materialCode} — ${r.materialName}`}>
          <span className="font-mono">{r.materialCode}</span>
          <span className="truncate text-xs text-fg-muted">{r.materialName}</span>
        </div>
      ),
    },
    {
      key: 'requestedQtyKg',
      label: tr.col.kg,
      sortKey: 'requestedQtyKg',
      altSorts: [{ sortKey: 'needByDate', label: tr.detail.needBy }],
      className: 'text-right',
      render: (r) => (
        <div className="flex flex-col">
          <span>{fmt.int(r.requestedQtyKg)}</span>
          <span className="text-xs text-fg-muted">{tr.col.needBy(fmt.date(r.needByDate, timeZone))}</span>
        </div>
      ),
    },
    {
      key: 'status',
      label: tr.col.status,
      sortKey: 'status',
      render: (r) => <StatusChip status={r.requestStatus} />,
    },
    {
      key: 'toPlan',
      label: tr.col.toPlan,
      sortKey: 'matchedTransferNumber',
      altSorts: [{ sortKey: 'plannedShipDate', label: tr.detail.plannedShip }],
      render: (r) => (
        <div className="flex flex-col">
          {r.matchedTransferNumber ? (
            <Link className={`w-fit whitespace-nowrap rounded text-primary hover:underline ${FOCUS_RING}`} to={transfersSearchPath(r.matchedTransferNumber)} aria-label={tr.col.openToList(r.matchedTransferNumber)}>
              {r.matchedTransferNumber}
            </Link>
          ) : (
            <span className="text-fg-muted">—</span>
          )}
          {r.plannedShipDate && <span className="whitespace-nowrap text-xs text-fg-muted">{tr.col.planned(fmt.date(r.plannedShipDate, timeZone))}</span>}
        </div>
      ),
    },
    ...(canStatus
      ? [
          {
            key: 'actions',
            label: tr.col.actions,
            locked: true,
            render: (r: TransferRequest) =>
              canStatus && r.requestStatus === 'SENT' ? <SentActions inRow request={r} erpWriteConfigured={erpWriteConfigured} onApprove={() => setApproving(r)} onAction={(target) => setChanging({ request: r, target })} /> : null,
          } satisfies Column<TransferRequest>,
        ]
      : []),
  ];

  const factoryOptions = (
    <>
      <option value="">{tr.list.all}</option>
      {factories.map((f) => (
        <option key={f.factoryId} value={f.factoryId}>
          {f.factoryCode}
        </option>
      ))}
    </>
  );
  const filterControls = (
    <>
      <Field label={tr.list.filterStatus}>
        {(c) => (
          <Select {...c} value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }}>
            <option value="">{tr.list.all}</option>
            {TRANSFER_REQUEST_STATUSES.map((s) => (
              <option key={s} value={s}>
                {tr.status[s]}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={tr.list.filterFrom}>
        {(c) => (
          <Select {...c} value={fromFactoryId} onChange={(e) => { setFromFactoryId(e.target.value); resetPage(); }}>
            {factoryOptions}
          </Select>
        )}
      </Field>
      <Field label={tr.list.filterTo}>
        {(c) => (
          <Select {...c} value={toFactoryId} onChange={(e) => { setToFactoryId(e.target.value); resetPage(); }}>
            {factoryOptions}
          </Select>
        )}
      </Field>
    </>
  );

  const hasPair = pair.factoryId !== '' && pair.materialId !== '';
  const filtered = query.search.trim() !== '' || status !== '' || fromFactoryId !== '' || toFactoryId !== '' || hasPair;
  return (
    <div className="flex flex-col gap-3">
      {notice && (
        <div role="status" className={ALERT_OK}>
          {notice.msg(t)}
        </div>
      )}
      {highlighted && (
        <div role="status" className={ALERT_OK}>
          {tr.list.createdRow(highlighted.requestCode)}
        </div>
      )}
      {canStatus && meta !== null && !erpWriteConfigured && (
        <div role="status" className={ALERT_WARN}>
          {tr.list.erpOff}
        </div>
      )}
      {hasPair && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-card border border-line bg-primary-soft px-3 py-2 text-sm">
          <span>{tr.list.pairFilter}</span>
          <Button size="sm" onClick={clearPair}>
            {tr.list.pairClear}
          </Button>
        </div>
      )}
      {canExport && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={picked.size === 0 || exporting} onClick={doExport}>
            {exporting ? tr.list.exporting : tr.list.exportButton(fmt.int(picked.size))}
          </Button>
          <Button disabled={rows.length === 0} onClick={() => setPicked((cur) => new Map([...cur, ...rows.map((r) => [r.transferRequestId, r.requestCode] as const)]))}>
            {tr.list.selectPage}
          </Button>
          <Button disabled={picked.size === 0} onClick={() => setPicked(new Map())}>
            {tr.list.clearSelection}
          </Button>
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
          <Button onClick={() => setReloadKey((k) => k + 1)}>{tr.list.retry}</Button>
        </div>
      )}
      <div ref={tableRef}>
        <DataTable
          toolbarCard
          wrap
          columnsId="transferRequests"
          activeFilterCount={countActiveFilters({ search: query.search.trim(), status, fromFactoryId, toFactoryId, pair: hasPair ? 'on' : '' }, ['search'])}
          columns={columns}
          rows={rows}
          rowKey={(r) => r.transferRequestId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={tr.list.searchPlaceholder}
          emptyText={error ? tr.list.emptyError : filtered ? tr.list.emptyFiltered : tr.list.empty}
          filters={filterControls}
          onRowClick={(r: TransferRequest) => setDetail(r)}
          selectedKey={detail ? detail.transferRequestId : highlightId}
        />
      </div>
      {detail && (
        <Drawer
          title={tr.detail.title(detail.requestCode)}
          subtitle={`${detail.fromFactoryCode} → ${detail.toFactoryCode} · ${detail.materialCode}`}
          size="md"
          onClose={() => setDetail(null)}
          restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${detail.transferRequestId}"]`)}
          footer={
            canStatus && detail.requestStatus === 'SENT' ? <SentActions request={detail} erpWriteConfigured={erpWriteConfigured} onApprove={() => setApproving(detail)} onAction={(target) => setChanging({ request: detail, target })} /> : undefined
          }
        >
          <RequestDetail request={detail} canConfirm={canStatus} onConfirmed={changed} reloadKey={reloadKey} />
        </Drawer>
      )}
      {changing && <ChangeTransferStatusDialog request={changing.request} target={changing.target} onClose={() => setChanging(null)} onSaved={changed} onStale={stale} />}
      {approving && <ApproveTransferDialog request={approving} onClose={() => setApproving(null)} onApproved={approved} onStale={stale} />}
    </div>
  );
}
