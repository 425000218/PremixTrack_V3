// Màn hình "Tồn bị khóa" (F06, US-LOC-02, US-VIE-03): danh sách lệnh khóa (lọc nhà máy, trạng thái; tìm mã NL, lý do; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10), nút Khóa hàng (block.create) và Mở khóa (block.release) chỉ hiện khi có quyền.
// Lọc, cắt trang, phạm vi nhà máy do API xử lý. Số tồn khả dụng, DOI, mức xem ở màn hình Vị thế (cùng một cách tính).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { formatDate } from '../transfers/TransferListPage';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { CreateBlockDialog, ReleaseBlockDialog } from './BlockDialogs';
import { listBlocks, type Block } from './blocksApi';

const NUMBER = new Intl.NumberFormat('en-US');
const STATUS_LABEL = { ACTIVE: 'Đang khóa', RELEASED: 'Đã mở' } as const;
const STATUS_CLASS = {
  ACTIVE: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  RELEASED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
} as const;

export function BlocksPage() {
  const { user } = useAuth();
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
        setError(err instanceof ApiError ? err.message : 'Không tải được danh sách lệnh khóa');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  const columns: Column<Block>[] = [
    { key: 'factoryCode', label: 'Nhà máy', sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'blockedKg', label: 'Kg khóa', sortKey: 'blockedKg', render: (r) => NUMBER.format(r.blockedKg), className: 'text-right' },
    { key: 'reason', label: 'Lý do', render: (r) => r.reason ?? <span className="text-slate-400">—</span> },
    { key: 'startDate', label: 'Bắt đầu', sortKey: 'startDate', render: (r) => formatDate(r.startDate) },
    { key: 'endDate', label: 'Kết thúc', sortKey: 'endDate', render: (r) => formatDate(r.endDate) },
    {
      key: 'status',
      label: 'Trạng thái',
      sortKey: 'status',
      render: (r) => <span className={`rounded px-2 py-0.5 text-xs ${STATUS_CLASS[r.status]}`}>{STATUS_LABEL[r.status]}</span>,
    },
    { key: 'createdByName', label: 'Người khóa', render: (r) => r.createdByName },
    { key: 'releasedByName', label: 'Người mở', render: (r) => r.releasedByName ?? <span className="text-slate-400">—</span> },
    ...(canRelease
      ? [
          {
            key: 'actions',
            label: '',
            render: (r: Block) =>
              r.status === 'ACTIVE' ? (
                <button type="button" className={BUTTON} onClick={() => setReleasing(r)}>
                  Mở khóa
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
        Nhà máy
        <select
          className={selectClass}
          value={factoryId}
          onChange={(e) => {
            setFactoryId(e.target.value);
            setQuery((q) => ({ ...q, page: 1 }));
          }}
        >
          <option value="">Tất cả</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Trạng thái
        <select
          className={selectClass}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setQuery((q) => ({ ...q, page: 1 }));
          }}
        >
          <option value="">Tất cả</option>
          <option value="ACTIVE">Đang khóa</option>
          <option value="RELEASED">Đã mở</option>
        </select>
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || factoryId !== '' || status !== '';

  return (
    <section className="flex flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">Tồn bị khóa</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Hàng nghi ngờ chất lượng. Tồn khả dụng, DOI và mức cảnh báo tính lại ở màn hình Vị thế sau khi khóa hoặc mở khóa.
          </p>
        </div>
        {canCreate && (
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setCreating(true)}>
            Khóa hàng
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
          Không tải được danh sách để lọc (nhà máy, nhóm nguyên liệu). Tải lại trang để thử lại.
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
          rowKey={(r) => `${r.blockId}`}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder="Tìm mã, tên nguyên liệu hoặc lý do"
          emptyText={error ? 'Không tải được dữ liệu' : filtered ? 'Không có lệnh khóa nào khớp bộ lọc' : 'Chưa có lệnh khóa nào'}
          filters={filterControls}
        />
      </div>

      {creating && (
        <CreateBlockDialog
          onClose={() => setCreating(false)}
          onSaved={(b) => {
            setCreating(false);
            setNotice(`Đã khóa ${NUMBER.format(b.blockedKg)} kg ${b.materialCode} tại ${b.factoryCode}`);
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
            setNotice(`Đã mở khóa ${b.materialCode} tại ${b.factoryCode} (kết thúc ${formatDate(b.endDate)})`);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </section>
  );
}
