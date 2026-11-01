// Màn hình "Tồn bị khóa" (F06, US-LOC-02, US-VIE-03): danh sách lệnh khóa (lọc nhà máy, trạng thái; tìm mã NL, lý do; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10), nút Khóa hàng (block.create) và Mở khóa (block.release) chỉ hiện khi có quyền.
// Lọc, cắt trang, phạm vi nhà máy do API xử lý. Số tồn khả dụng, DOI, mức xem ở màn hình Vị thế (cùng một cách tính).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { CreateBlockDialog, ReleaseBlockDialog } from './BlockDialogs';
import { listBlocks, type Block } from './blocksApi';

const STATUS_CLASS = {
  ACTIVE: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  RELEASED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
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
  const [status, setStatus] = useState('');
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
    { key: 'factoryCode', label: t.blocks.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: t.blocks.col.materialCode, sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: t.blocks.col.materialName, sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'blockedKg', label: t.blocks.col.blockedKg, sortKey: 'blockedKg', render: (r) => fmt.dec(r.blockedKg, 3), className: 'text-right' },
    { key: 'reason', label: t.blocks.col.reason, render: (r) => r.reason ?? <span className="text-slate-400">—</span> },
    { key: 'startDate', label: t.blocks.col.startDate, sortKey: 'startDate', render: (r) => date(r.startDate) },
    { key: 'endDate', label: t.blocks.col.endDate, sortKey: 'endDate', render: (r) => date(r.endDate) },
    {
      key: 'status',
      label: t.blocks.col.status,
      sortKey: 'status',
      render: (r) => <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASS[r.status]}`}>{t.blocks.status[r.status]}</span>,
    },
    { key: 'createdByName', label: t.blocks.col.createdBy, render: (r) => r.createdByName },
    { key: 'releasedByName', label: t.blocks.col.releasedBy, render: (r) => r.releasedByName ?? <span className="text-slate-400">—</span> },
    ...(canRelease
      ? [
          {
            key: 'actions',
            label: '',
            render: (r: Block) =>
              r.status === 'ACTIVE' ? (
                <button type="button" className={BUTTON} onClick={() => setReleasing(r)}>
                  {t.blocks.releaseAction}
                </button>
              ) : null,
          } satisfies Column<Block>,
        ]
      : []),
  ];

  const selectClass = `${INPUT} w-auto`;
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        {t.blocks.filter.factory}
        <select
          className={selectClass}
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
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t.blocks.filter.status}
        <select
          className={selectClass}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setQuery((q) => ({ ...q, page: 1 }));
          }}
        >
          <option value="">{t.blocks.all}</option>
          <option value="ACTIVE">{t.blocks.status.ACTIVE}</option>
          <option value="RELEASED">{t.blocks.status.RELEASED}</option>
        </select>
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || factoryId !== '' || status !== '';

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{t.blocks.title}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{t.blocks.subtitle}</p>
        </div>
        {canCreate && (
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setCreating(true)}>
            {t.blocks.blockAction}
          </button>
        )}
      </header>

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
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.blocks.retry}
          </button>
        </div>
      )}

      <div className={CARD}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => `${r.blockId}`}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={t.blocks.searchPlaceholder}
          emptyText={error ? t.blocks.emptyLoadFailed : filtered ? t.blocks.emptyFiltered : t.blocks.emptyNoData}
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
