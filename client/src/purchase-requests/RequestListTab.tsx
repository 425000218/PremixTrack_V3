// Tab "Danh sách đề nghị" của Đề nghị mua (F08, UF-08): lọc trạng thái, nhà máy, khoảng ngày tạo; tìm mã, số PO, NL; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10. Người có purchase-request.export chọn dòng để Xuất Excel; người có purchase-request.status
// đổi trạng thái đề nghị SENT bằng cách bấm chip trạng thái (AC-SUP-07.34; MATCHED cần số PO, hủy phải xác nhận), dòng vừa đổi sáng nhẹ. Lọc, cắt trang, phạm vi nhà máy do API xử lý.
// Chữ qua t, số và ngày qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, type PageMeta } from '../api/client';
import { searchFromUrl } from '../position/pairLinks';
import { highlightFromUrl } from '../transfers/transferRequestLogic';
import { useAuth } from '../auth/AuthProvider';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { countActiveFilters } from '../ui/filterCount';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR } from '../ui/styles';
import { SupplierLabel } from '../ui/SupplierLabel';
import { held, heldError, heldLoadError, type Held } from './heldMessage';
import { exportRequests, listRequests, REQUEST_STATUSES, type PurchaseRequest } from './purchaseRequestApi';
import { ChangeStatusDialog } from './RequestDialogs';
import { Button } from '../ui/Button';
import { Field, Select } from '../ui/Field';
import { Drawer } from '../ui/Drawer';
import { RequestDetail } from './DetailPanels';
import { ErpStatusSection } from './ErpStatusSection';
import { RequestStepDots } from './RequestStepper';
import { canChangeRequest, flashKey } from './statusChange';
import { RequestStatusChip } from './StatusChips';
import { useRowFlash } from '../ui/useRowFlash';
import { DateInput } from '../ui/DateInput';

export function RequestListTab({
  canCreate,
  canStatus,
  canExport,
  reloadToken,
  onNotice,
}: {
  /** purchase-request.create: nút "Gửi ERP" trong khung chi tiết (AC-SUP-07.26). */
  canCreate: boolean;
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
  const [params, setParams] = useSearchParams();
  // ?search= từ liên kết "Xem trong Danh sách đề nghị" (AC-SUP-07.38) đặt sẵn ô tìm khi mở tab.
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'requestCode', order: 'desc', search: searchFromUrl(params) });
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
  const [detail, setDetail] = useState<PurchaseRequest | null>(null); // dòng đang mở ở panel chi tiết
  const tableRef = useRef<HTMLDivElement>(null);
  const rowFlash = useRowFlash(rows, (r) => flashKey(r.requestId, r.requestStatus));
  // Dòng vừa tạo từ chi tiết cặp (AC-SUP-07.38): ?highlight=<id> chỉ đọc một lần; tìm thấy thì cuộn tới, tô, rồi gỡ tham số (F5 không tô lại).
  const [highlightId] = useState(() => highlightFromUrl(params));
  const highlightDone = useRef(false);
  useEffect(() => {
    if (highlightId === null || highlightDone.current) return;
    const row = rows.find((r) => r.requestId === highlightId);
    if (!row) return;
    highlightDone.current = true;
    const el = tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${highlightId}"]`);
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
    rowFlash.flash(flashKey(row.requestId, row.requestStatus));
    const next = new URLSearchParams(params);
    next.delete('highlight');
    next.delete('search');
    setParams(next, { replace: true });
  }, [rows, highlightId]); // eslint-disable-line react-hooks/exhaustive-deps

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
              <label className="flex size-6 items-center justify-center max-md:-m-2 max-md:size-10">
                <input type="checkbox" className="size-4 accent-primary" aria-label={pr.chooseRow(r.requestCode)} checked={picked.has(r.requestId)} onChange={(e) => toggle(r, e.target.checked)} />
              </label>
            ),
          } satisfies Column<PurchaseRequest>,
        ]
      : []),
    // Bố cục gọn (không cuộn ngang ở 1280 và 1536 px; đổi trạng thái bằng chip trong ô Trạng thái, không có cột hành động riêng): cột phụ gộp hai dòng trong một ô, tên dài cắt bằng truncate (đủ chữ ở title).
    {
      key: 'requestCode',
      label: pr.list.codeCell,
      sortKey: 'requestCode',
      render: (r) => (
        <div className="flex flex-col">
          <span className="font-mono">{r.requestCode}</span>
          <span className="text-xs text-fg-muted">{fmt.date(r.requestDate, timeZone)}</span>
        </div>
      ),
    },
    { key: 'factoryCode', label: pr.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode },
    {
      key: 'materialCode',
      label: pr.list.material,
      sortKey: 'materialCode',
      render: (r) => (
        <div className="flex max-w-48 flex-col" title={`${r.materialCode} — ${r.materialName}`}>
          <span className="font-mono">{r.materialCode}</span>
          <span className="truncate text-xs text-fg-muted">{r.materialName}</span>
        </div>
      ),
    },
    {
      key: 'requestedQtyKg',
      label: pr.list.kgCell,
      sortKey: 'requestedQtyKg',
      render: (r) => (
        <div className="flex flex-col">
          <span>{fmt.dec(r.requestedQtyKg, 3)}</span>
          <span className="text-xs text-fg-muted">{pr.list.needByShort(fmt.date(r.needByDate, timeZone))}</span>
        </div>
      ),
      className: 'text-right',
    },
    {
      key: 'status',
      label: pr.list.statusCell,
      sortKey: 'status',
      render: (r) => (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="inline-flex items-center gap-1.5">
            <RequestStepDots status={r.requestStatus} />
            <RequestStatusChip status={r.requestStatus} onChange={canChangeRequest(canStatus, r.requestStatus) ? () => setChanging(r) : undefined} />
          </span>
          {r.matchedPoNumber && <span className="text-xs text-fg-muted">{pr.list.poShort(r.matchedPoNumber)}</span>}
        </div>
      ),
    },
    {
      key: 'supplierName',
      label: pr.list.supplierCell,
      sortKey: 'supplierName',
      render: (r) => (
        <div className="flex max-w-32 flex-col" title={`${r.supplierName ?? '—'} · ${r.createdByName}`}>
          <span className="truncate">{r.supplierName ? <SupplierLabel name={r.supplierName} shortName={r.supplierShortName} /> : <span className="text-fg-muted">—</span>}</span>
          <span className="truncate text-xs text-fg-muted">{r.createdByName}</span>
        </div>
      ),
    },
  ];

  const resetPage = () => setQuery((q) => ({ ...q, page: 1 }));
  const filterControls = (
    <>
      <Field label={pr.filter.status}>
        {(c) => (
          <Select {...c} value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }}>
          <option value="">{t.common.table.all}</option>
          {REQUEST_STATUSES.map((s) => (
            <option key={s} value={s}>
              {pr.requestStatus[s]}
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
      <Field label={pr.filter.from}>
        {(c) => <DateInput {...c} value={dateFrom} max={dateTo || undefined} onChange={(value) => { setDateFrom(value); resetPage(); }} />}
      </Field>
      <Field label={pr.filter.to}>
        {(c) => <DateInput {...c} value={dateTo} min={dateFrom || undefined} onChange={(value) => { setDateTo(value); resetPage(); }} />}
      </Field>
    </>
  );

  const filtered = query.search.trim() !== '' || status !== '' || factoryId !== '' || dateFrom !== '' || dateTo !== '';
  return (
    <div className="flex flex-col gap-3">
      {canExport && (
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" disabled={picked.size === 0 || exporting} onClick={doExport}>
            {exporting ? pr.list.exporting : pr.list.exportButton(fmt.int(picked.size))}
          </Button>
          <Button disabled={rows.length === 0} onClick={() => setPicked((cur) => new Map([...cur, ...rows.map((r) => [r.requestId, r.requestCode] as const)]))}>{pr.selectPage}</Button>
          <Button disabled={picked.size === 0} onClick={() => setPicked(new Map())}>{pr.clearSelection}</Button>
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
          <Button onClick={() => setReloadKey((k) => k + 1)}>{pr.retry}</Button>
        </div>
      )}
      <div ref={tableRef}>
      <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters({ search: query.search.trim(), status, factoryId, dateFrom, dateTo }, ['search'])}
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
          onRowClick={(r: PurchaseRequest) => setDetail(r)}
          selectedKey={detail ? detail.requestId : highlightId}
          rowClassName={rowFlash.rowClassName}
        />
      </div>
      {detail && (
        <Drawer
          title={pr.detail.requestTitle(detail.requestCode)}
          subtitle={`${detail.factoryCode} · ${detail.materialCode}`}
          size="md"
          onClose={() => setDetail(null)}
          restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${detail.requestId}"]`)}
        >
          <RequestDetail request={detail} status={<RequestStatusChip status={detail.requestStatus} onChange={canChangeRequest(canStatus, detail.requestStatus) ? () => setChanging(detail) : undefined} />} erp={<ErpStatusSection request={detail} canSend={canCreate} />} />
        </Drawer>
      )}
      {changing && (
        <ChangeStatusDialog
          request={changing}
          onClose={() => setChanging(null)}
          onSaved={(r) => {
            setChanging(null);
            setDetail(null); // đề nghị đã đổi: bỏ panel đang mở số cũ
            onNotice(held((m) => m.purchaseRequests.list.changed(r.requestCode, r.requestStatus, r.matchedPoNumber)));
            setReloadKey((k) => k + 1);
            rowFlash.flash(flashKey(r.requestId, r.requestStatus));
          }}
        />
      )}
    </div>
  );
}
