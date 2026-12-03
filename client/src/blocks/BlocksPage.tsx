// Màn hình "Tồn bị khóa" (F06, US-LOC-02, US-VIE-03): danh sách lệnh khóa (lọc nhà máy, trạng thái; tìm mã NL, lý do; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10), nút Khóa hàng (block.create) và Mở khóa (block.release) chỉ hiện khi có quyền.
// Lọc, cắt trang, phạm vi nhà máy do API xử lý. Số tồn khả dụng, DOI, mức xem ở màn hình Vị thế (cùng một cách tính).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { Field, Select } from '../ui/Field';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK } from '../ui/styles';
import { countActiveFilters } from '../ui/filterCount';
import { MATERIAL_CELL_WIDTH, MaterialCell } from '../ui/MaterialCell';
import { CreateBlockDialog, ReleaseBlockDialog } from './BlockDialogs';
import { getBlockSummary, listBlocks, type Block, type BlockSummary as BlockSummaryData } from './blocksApi';
import { BlockStatusChips, BlockSummaryCards } from './BlockSummary';
import { blockEmptyKind, DEFAULT_STATUS_FILTER, statusFilterForCount } from './blockStatusFilter';
import { Button } from '../ui/Button';

const STATUS_CLASS = {
  ACTIVE: 'border border-warning/40 bg-warning-soft text-warning-soft-fg',
  RELEASED: 'border border-success/40 bg-success-soft text-success-soft-fg',
} as const;

export function BlocksPage() {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm effect tải lại dữ liệu.
  const tRef = useRef(t);
  tRef.current = t;
  const date = (iso: string | null) => fmt.date(iso, user?.timeZone ?? '');
  const canCreate = can(user, 'block.create');
  const canRelease = can(user, 'block.release');
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'startDate', order: 'desc' });
  const [factoryId, setFactoryId] = useState('');
  const [status, setStatus] = useState<string>(DEFAULT_STATUS_FILTER);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<Block[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [creating, setCreating] = useState(false);
  const [releasing, setReleasing] = useState<Block | null>(null);
  const [optionsError, setOptionsError] = useState(false); // RS-14

  const queryString = useMemo(() => toQueryString(query, { factoryId, status }), [query, factoryId, status]);
  // Ba thẻ theo nhà máy + tìm kiếm, KHÔNG theo trạng thái hay trang: bấm chip không làm số thẻ nhảy (AC-LOC-02.9).
  const summaryQuery = useMemo(() => {
    const params = new URLSearchParams();
    if (query.search.trim()) params.set('search', query.search.trim());
    if (factoryId) params.set('factoryId', factoryId);
    return params.toString();
  }, [query.search, factoryId]);
  const [summary, setSummary] = useState<BlockSummaryData | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);

  const changeStatus = (next: string) => {
    setStatus(next);
    setQuery((q) => ({ ...q, page: 1 }));
  };

  useEffect(() => {
    const controller = new AbortController();
    getBlockSummary(summaryQuery, controller.signal)
      .then((s) => {
        setSummary(s);
        setSummaryFailed(false);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setSummary(null);
        setSummaryFailed(true);
      });
    return () => controller.abort();
  }, [summaryQuery, reloadKey]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => (setFactories([]), setOptionsError(true)));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listBlocks(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : tRef.current.blocks.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  const columns: Column<Block>[] = [
    {
      key: 'materialCode',
      label: t.blocks.col.materialCode,
      sortKey: 'materialCode',
      altSorts: [
        { sortKey: 'materialName', label: t.blocks.col.materialNameShort },
        { sortKey: 'factoryCode', label: t.blocks.col.factory },
      ],
      pin: MATERIAL_CELL_WIDTH,
      render: (r) => <MaterialCell code={r.materialCode} name={r.materialName} factory={r.factoryCode} factoryLabel={t.blocks.col.factory} />,
    },
    { key: 'blockedKg', label: t.blocks.col.blockedKg, sortKey: 'blockedKg', render: (r) => fmt.dec(r.blockedKg, 3), className: 'text-right whitespace-nowrap' },
    { key: 'reason', label: t.blocks.col.reason, render: (r) => (r.reason ? <span title={r.reason} className="line-clamp-2 max-w-64 leading-tight">{r.reason}</span> : <span className="text-fg-muted">—</span>) },
    { key: 'startDate', label: t.blocks.col.startDate, sortKey: 'startDate', render: (r) => date(r.startDate), className: 'whitespace-nowrap' },
    { key: 'endDate', label: t.blocks.col.endDate, sortKey: 'endDate', render: (r) => date(r.endDate), className: 'whitespace-nowrap', minor: true },
    {
      key: 'status',
      label: t.blocks.col.status,
      sortKey: 'status',
      locked: true,
      className: 'whitespace-nowrap',
      render: (r) => <span className={`rounded-chip px-2 py-0.5 text-xs ${STATUS_CLASS[r.status]}`}>{t.blocks.status[r.status]}</span>,
    },
    { key: 'createdByName', label: t.blocks.col.createdBy, render: (r) => r.createdByName, className: 'whitespace-nowrap', minor: true },
    { key: 'releasedByName', label: t.blocks.col.releasedBy, render: (r) => r.releasedByName ?? <span className="text-fg-muted">—</span>, className: 'whitespace-nowrap', minor: true },
    ...(canRelease
      ? [
          {
            key: 'actions',
            label: t.blocks.col.actions,
            locked: true,
            className: 'whitespace-nowrap',
            render: (r: Block) =>
              r.status === 'ACTIVE' ? (
                <Button onClick={() => setReleasing(r)}>{t.blocks.releaseAction}</Button>
              ) : null,
          } satisfies Column<Block>,
        ]
      : []),
  ];

  const filterControls = (
    <>
      <Field label={t.blocks.filter.factory} className="sm:w-24">
        {(c) => (
          <Select
            {...c}
            value={factoryId}
            onChange={(e) => {
              setFactoryId(e.target.value);
              setQuery((q) => ({ ...q, page: 1 }));
            }}
          >
            <option value="">{t.blocks.all}</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <BlockStatusChips status={status} onStatusChange={changeStatus} />
    </>
  );

  const emptyKind = blockEmptyKind(query.search, factoryId, status);

  return (
    <section className="flex flex-col gap-2">
      <PageHeader
        title={t.blocks.title}
        subtitle={t.blocks.subtitle}
        actions={
          canCreate && (
            <Button variant="primary" onClick={() => setCreating(true)}>
              {t.blocks.blockAction}
            </Button>
          )
        }
      />

      {notice && (
        <div role="status" className={ALERT_OK}>
          {notice}
        </div>
      )}
      {optionsError && (
        <div role="alert" className={ALERT_ERROR}>
          {t.blocks.optionsFailed}
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{t.blocks.retry}</Button>
        </div>
      )}

      <BlockSummaryCards summary={summary} failed={summaryFailed} status={status} onStatusChange={changeStatus} />

      <div>
        <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters({ factoryId, status: statusFilterForCount(status) })}
          wrap
          columnsId="blocks"
          columns={columns}
          rows={rows}
          rowKey={(r) => `${r.blockId}`}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={t.blocks.searchPlaceholder}
          emptyText={error ? t.blocks.emptyLoadFailed : t.blocks[emptyKind]}
          filters={filterControls}
        />
      </div>

      {creating && (
        <CreateBlockDialog
          onClose={() => setCreating(false)}
          onSaved={(b) => {
            setCreating(false);
            setNotice(t.blocks.blocked(fmt.dec(b.blockedKg, 3), b.materialCode, b.factoryCode));
            setReloadKey((k) => k + 1);
          }}
        />
      )}
      {releasing && (
        <ReleaseBlockDialog
          block={releasing}
          onClose={() => setReleasing(null)}
          onSaved={(b) => {
            setReleasing(null);
            setNotice(t.blocks.released(b.materialCode, b.factoryCode, date(b.endDate)));
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </section>
  );
}
