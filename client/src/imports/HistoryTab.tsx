// Tab "Lịch sử nạp" (F03b, US-SUP-08; cần import.view): danh sách lần nạp (lọc loại file, khoảng ngày chốt, người nạp; tìm; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10) và cảnh báo chất lượng của lần nạp được chọn (cũng phân trang, sắp xếp, lọc, tìm).
// Lọc, cắt trang đều do API xử lý (DataTable chỉ hiển thị).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import { BATCH_TYPE_LABEL, formatDate, formatDateTime, NUMBER, RULE_LABEL } from './importUi';
import { BATCH_TYPES, getImportBatch, listImportBatches, type BatchType, type ImportBatch, type ImportBatchDetail, type ImportIssue } from './importsApi';

interface Filters {
  batchType: string;
  snapshotFrom: string;
  snapshotTo: string;
  importedBy: string;
}
const NO_FILTERS: Filters = { batchType: '', snapshotFrom: '', snapshotTo: '', importedBy: '' };

/** Tải một trang từ API danh sách; trả trạng thái và hàm thử lại. */
function useServerList<T>(load: (signal: AbortSignal) => Promise<{ data: T[]; meta?: PageMeta }>, deps: unknown[]) {
  const [rows, setRows] = useState<T[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    load(controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : 'Không tải được dữ liệu');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);

  return { rows, meta, loading, error, reload: () => setReloadKey((k) => k + 1) };
}

function IssuesPanel({ batch, onClose }: { batch: ImportBatch; onClose(): void }) {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'issueId' });
  const [ruleCode, setRuleCode] = useState('');
  const [header, setHeader] = useState<ImportBatchDetail['batch'] | null>(null);
  const queryString = useMemo(() => toQueryString(query, { ruleCode }), [query, ruleCode]);

  const { rows, meta, loading, error, reload } = useServerList<ImportIssue>(
    async (signal) => {
      const res = await getImportBatch(batch.batchId, queryString, signal);
      setHeader(res.data.batch);
      return { data: res.data.issues, meta: res.meta };
    },
    [batch.batchId, queryString],
  );

  const columns: Column<ImportIssue>[] = [
    { key: 'ruleCode', label: 'Quy tắc', sortKey: 'ruleCode', render: (r) => RULE_LABEL[r.ruleCode] ?? r.ruleCode },
    { key: 'severity', label: 'Mức', sortKey: 'severity', render: (r) => r.severity },
    { key: 'factoryCode', label: 'Nhà máy', sortKey: 'factoryCode', render: (r) => r.factoryCode ?? '—' },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (r) => r.materialCode ?? '—' },
    { key: 'materialName', label: 'Tên nguyên liệu', render: (r) => r.materialName ?? '—' },
    { key: 'detail', label: 'Chi tiết', render: (r) => r.detail ?? '—', className: 'whitespace-normal min-w-72' },
  ];

  const shown = header ?? batch;
  return (
    <section className={`${CARD} flex flex-col gap-3 p-4`} aria-label="Cảnh báo của lần nạp">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">
            Lần nạp #{batch.batchId}: {BATCH_TYPE_LABEL[batch.batchType]}, ngày chốt {formatDate(shown.snapshotDate)}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {shown.fileName} · {NUMBER.format(shown.totalRows)} dòng đọc, {NUMBER.format(shown.validRows)} hợp lệ, {NUMBER.format(shown.errorRows)} lỗi · nạp bởi{' '}
            {shown.importedByName} ({shown.importedByUsername}) lúc {formatDateTime(shown.importedAt)}
            {shown.notes ? ` · ${shown.notes}` : ''}
          </p>
        </div>
        <button type="button" className={BUTTON} onClick={onClose}>
          Đóng
        </button>
      </div>
      {error && (
        <div className={ALERT_ERROR} role="alert">
          {error}
          <button type="button" className={`${BUTTON} ml-2`} onClick={reload}>
            Thử lại
          </button>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.issueId}
        meta={meta}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
        searchPlaceholder="Chi tiết, nhà máy, mã hoặc tên NL…"
        emptyText="Lần nạp này không có cảnh báo nào khớp bộ lọc"
        filters={
          <label className="flex flex-col gap-1 text-sm">
            Quy tắc
            <select
              className={`${INPUT} w-auto`}
              value={ruleCode}
              onChange={(e) => {
                setRuleCode(e.target.value);
                setQuery((q) => ({ ...q, page: 1 }));
              }}
            >
              <option value="">Tất cả</option>
              {Object.entries(RULE_LABEL).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        }
      />
    </section>
  );
}

export function HistoryTab() {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'importedAt', order: 'desc' });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [userInput, setUserInput] = useState('');
  const [selected, setSelected] = useState<ImportBatch | null>(null);
  const queryString = useMemo(() => toQueryString(query, { ...filters }), [query, filters]);

  const { rows, meta, loading, error, reload } = useServerList<ImportBatch>((signal) => listImportBatches(queryString, signal), [queryString]);

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const columns: Column<ImportBatch>[] = [
    { key: 'batchId', label: 'Lần nạp', sortKey: 'batchId', render: (r) => `#${r.batchId}` },
    { key: 'batchType', label: 'Loại file', sortKey: 'batchType', render: (r) => BATCH_TYPE_LABEL[r.batchType] },
    { key: 'snapshotDate', label: 'Ngày chốt', sortKey: 'snapshotDate', render: (r) => formatDate(r.snapshotDate) },
    { key: 'fileName', label: 'File', sortKey: 'fileName', render: (r) => r.fileName },
    { key: 'totalRows', label: 'Dòng đọc', sortKey: 'totalRows', render: (r) => NUMBER.format(r.totalRows), className: 'text-right' },
    { key: 'validRows', label: 'Hợp lệ', sortKey: 'validRows', render: (r) => NUMBER.format(r.validRows), className: 'text-right' },
    { key: 'errorRows', label: 'Lỗi', sortKey: 'errorRows', render: (r) => NUMBER.format(r.errorRows), className: 'text-right' },
    {
      key: 'issueCount',
      label: 'Cảnh báo',
      sortKey: 'issueCount',
      className: 'text-right',
      render: (r) =>
        r.issueCount > 0 ? (
          <button type="button" className="font-medium text-sky-700 hover:underline dark:text-sky-400" onClick={() => setSelected(r)}>
            {NUMBER.format(r.issueCount)}
          </button>
        ) : (
          '0'
        ),
    },
    { key: 'importedBy', label: 'Người nạp', sortKey: 'importedBy', render: (r) => r.importedByUsername },
    { key: 'importedAt', label: 'Thời điểm', sortKey: 'importedAt', render: (r) => formatDateTime(r.importedAt) },
    { key: 'notes', label: 'Ghi chú', render: (r) => r.notes ?? '—', className: 'whitespace-normal min-w-48' },
    {
      key: 'detail',
      label: '',
      render: (r) => (
        <button type="button" className={BUTTON} onClick={() => setSelected(r)}>
          Chi tiết
        </button>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <section className={`${CARD} flex flex-col gap-3 p-4`}>
        {error && (
          <div className={ALERT_ERROR} role="alert">
            {error}
            <button type="button" className={`${BUTTON} ml-2`} onClick={reload}>
              Thử lại
            </button>
          </div>
        )}
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.batchId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder="Tên file, người nạp…"
          emptyText="Chưa có lần nạp nào khớp bộ lọc"
          filters={
            <>
              <label className="flex flex-col gap-1 text-sm">
                Loại file
                <select className={`${INPUT} w-auto`} value={filters.batchType} onChange={(e) => setFilter('batchType', e.target.value)}>
                  <option value="">Tất cả</option>
                  {BATCH_TYPES.map((t: BatchType) => (
                    <option key={t} value={t}>
                      {BATCH_TYPE_LABEL[t]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Ngày chốt từ
                <input className={`${INPUT} w-auto`} type="date" value={filters.snapshotFrom} onChange={(e) => setFilter('snapshotFrom', e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                đến
                <input className={`${INPUT} w-auto`} type="date" value={filters.snapshotTo} onChange={(e) => setFilter('snapshotTo', e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                Người nạp (tên đăng nhập)
                <input
                  className={`${INPUT} w-44`}
                  value={userInput}
                  onChange={(e) => setUserInput(e.target.value)}
                  onBlur={() => userInput.trim() !== filters.importedBy && setFilter('importedBy', userInput.trim())}
                  onKeyDown={(e) => e.key === 'Enter' && setFilter('importedBy', userInput.trim())}
                />
              </label>
              <button
                type="button"
                className={BUTTON}
                onClick={() => {
                  setFilters(NO_FILTERS);
                  setUserInput('');
                  setQuery((q) => ({ ...q, page: 1 }));
                }}
              >
                Bỏ lọc
              </button>
            </>
          }
        />
      </section>
      {selected && <IssuesPanel key={selected.batchId} batch={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}
