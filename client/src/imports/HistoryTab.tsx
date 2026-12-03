// Tab "Lịch sử nạp" (F03b, US-SUP-08; cần import.view): danh sách lần nạp (lọc loại file, khoảng ngày chốt, người nạp; tìm; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10) và cảnh báo chất lượng của lần nạp được chọn (cũng phân trang, sắp xếp, lọc, tìm).
// Lọc, cắt trang đều do API xử lý (DataTable chỉ hiển thị).
// Mỗi dòng có "Xem nội dung" và "Tải file gốc" (US-SUP-12): file không còn trên máy chủ → báo rõ, không lỗi trang.
import { useEffect, useMemo, useState, type Ref } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { SectionTitle } from '../layout/SectionTitle';
import { Card } from '../ui/Card';
import { ALERT_ERROR, CARD, FOCUS_RING } from '../ui/styles';
import { useRevealOnOpen } from '../ui/useRevealOnOpen';
import { RULE_CODES, useImportFormat } from './importUi';
import { ImportFileViewer } from './ImportFileViewer';
import { BATCH_TYPES, downloadImportFile, getImportBatch, listImportBatches, type BatchType, type ImportBatch, type ImportBatchDetail, type ImportIssue } from './importsApi';
import { DateInput } from '../ui/DateInput';

interface Filters {
  batchType: string;
  snapshotFrom: string;
  snapshotTo: string;
  importedBy: string;
}
const NO_FILTERS: Filters = { batchType: '', snapshotFrom: '', snapshotTo: '', importedBy: '' };

/** Tải một trang từ API danh sách; trả trạng thái và hàm thử lại. */
export function useServerList<T>(load: (signal: AbortSignal) => Promise<{ data: T[]; meta?: PageMeta }>, deps: unknown[]) {
  const { t } = useI18n();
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
        setError(err instanceof ApiError ? err.message : t.imports.history.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, reloadKey]);

  return { rows, meta, loading, error, reload: () => setReloadKey((k) => k + 1) };
}

function IssuesPanel({ batch, onClose, headingRef }: { batch: ImportBatch; onClose(): void; headingRef: Ref<HTMLHeadingElement> }) {
  const { t } = useI18n();
  const h = t.imports.history;
  const { num, date, dateTime, batchType, rule } = useImportFormat();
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
    { key: 'ruleCode', label: h.issuesCol.rule, sortKey: 'ruleCode', render: (r) => rule(r.ruleCode) },
    { key: 'severity', label: h.issuesCol.severity, sortKey: 'severity', render: (r) => r.severity },
    { key: 'factoryCode', label: h.issuesCol.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode ?? '—' },
    { key: 'materialCode', label: h.issuesCol.materialCode, sortKey: 'materialCode', render: (r) => r.materialCode ?? '—' },
    { key: 'materialName', label: h.issuesCol.materialName, render: (r) => r.materialName ?? '—' },
    { key: 'detail', label: h.issuesCol.detail, render: (r) => r.detail ?? '—', className: 'whitespace-normal min-w-72' },
  ];

  const shown = header ?? batch;
  return (
    <section className={`${CARD} flex flex-col gap-3 p-4`} aria-label={h.issuesAria}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <SectionTitle headingRef={headingRef} tabIndex={-1}>{h.issuesTitle(String(batch.batchId), batchType(batch.batchType), date(shown.snapshotDate))}</SectionTitle>
          <p className="text-sm text-fg-muted">
            {h.issuesSummary(
              shown.fileName,
              num(shown.totalRows),
              num(shown.validRows),
              num(shown.errorRows),
              shown.importedByName,
              shown.importedByUsername,
              dateTime(shown.importedAt),
            )}
            {shown.notes ? ` · ${shown.notes}` : ''}
          </p>
        </div>
        <Button onClick={onClose}>
          {t.imports.common.close}
        </Button>
      </div>
      {error && (
        <div className={ALERT_ERROR} role="alert">
          {localizeApiMessage(error)}
          <Button className="ml-2" onClick={reload}>
            {t.imports.common.retry}
          </Button>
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
        searchPlaceholder={h.issuesSearch}
        emptyText={error ? h.loadFailed : h.issuesEmpty}
        filters={
          <Field label={h.rule}>
            {(c) => (
              <Select
                {...c}
                className="w-auto"
                value={ruleCode}
                onChange={(e) => {
                  setRuleCode(e.target.value);
                  setQuery((q) => ({ ...q, page: 1 }));
                }}
              >
                <option value="">{t.imports.common.all}</option>
                {RULE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {rule(code)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        }
      />
    </section>
  );
}

export function HistoryTab() {
  const { t } = useI18n();
  const h = t.imports.history;
  const { num, date, dateTime, batchType } = useImportFormat();
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'importedAt', order: 'desc' });
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const [userInput, setUserInput] = useState('');
  const [selected, setSelected] = useState<ImportBatch | null>(null);
  const [viewing, setViewing] = useState<ImportBatch | null>(null);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const queryString = useMemo(() => toQueryString(query, { ...filters }), [query, filters]);
  // Khung cảnh báo nằm cuối trang, sau tới 50 dòng: mở thì cuộn tới + focus tiêu đề, đóng thì trả focus về nút đã bấm (AC-SUP-08.4).
  // "Xem nội dung" mở Dialog (tự quản focus) nên không cần.
  const reveal = useRevealOnOpen<HTMLHeadingElement>();
  const openIssues = (r: ImportBatch, opener: HTMLElement) => {
    setSelected(r);
    reveal.request(opener);
  };

  const { rows, meta, loading, error, reload } = useServerList<ImportBatch>((signal) => listImportBatches(queryString, signal), [queryString]);

  const download = async (r: ImportBatch) => {
    setDownloadingId(r.batchId);
    setDownloadError(null);
    try {
      await downloadImportFile(r);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      const why = err instanceof ApiError && err.status === 404 ? h.file.missing : localizeApiMessage(err instanceof ApiError ? err.message : null);
      setDownloadError(`${h.file.downloadFailed(String(r.batchId))}. ${why}`.trim());
    } finally {
      setDownloadingId(null);
    }
  };

  const setFilter = <K extends keyof Filters>(key: K, value: Filters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const columns: Column<ImportBatch>[] = [
    { key: 'batchId', label: h.col.batch, sortKey: 'batchId', render: (r) => `#${r.batchId}` },
    { key: 'batchType', label: h.col.type, sortKey: 'batchType', render: (r) => batchType(r.batchType) },
    { key: 'snapshotDate', label: h.col.snapshotDate, sortKey: 'snapshotDate', render: (r) => date(r.snapshotDate) },
    { key: 'fileName', label: h.col.file, sortKey: 'fileName', render: (r) => r.fileName },
    { key: 'totalRows', label: h.col.totalRows, sortKey: 'totalRows', render: (r) => num(r.totalRows), className: 'text-right' },
    { key: 'validRows', label: h.col.validRows, sortKey: 'validRows', render: (r) => num(r.validRows), className: 'text-right' },
    { key: 'errorRows', label: h.col.errorRows, sortKey: 'errorRows', render: (r) => num(r.errorRows), className: 'text-right' },
    {
      key: 'issueCount',
      label: h.col.issueCount,
      sortKey: 'issueCount',
      className: 'text-right',
      render: (r) =>
        r.issueCount > 0 ? (
          <button type="button" className={`inline-flex items-center rounded font-medium text-primary underline max-md:min-h-10 max-md:min-w-10 ${FOCUS_RING}`} onClick={(e) => openIssues(r, e.currentTarget)}>
            {num(r.issueCount)}
          </button>
        ) : (
          '0'
        ),
    },
    { key: 'importedBy', label: h.col.importedBy, sortKey: 'importedBy', render: (r) => r.importedByUsername },
    { key: 'importedAt', label: h.col.importedAt, sortKey: 'importedAt', render: (r) => dateTime(r.importedAt) },
    { key: 'notes', label: h.col.notes, render: (r) => r.notes ?? '—', className: 'whitespace-normal min-w-48' },
    {
      key: 'detail',
      label: '',
      render: (r) => (
        <span className="flex flex-nowrap gap-1">
          <Button size="sm" onClick={(e) => openIssues(r, e.currentTarget)}>
            {h.detail}
          </Button>
          <Button size="sm" onClick={() => setViewing(r)} aria-label={h.file.viewAria(String(r.batchId))}>
            {h.file.view}
          </Button>
          <Button size="sm" onClick={() => download(r)} loading={downloadingId === r.batchId} aria-label={h.file.downloadAria(String(r.batchId))}>
            {h.file.download}
          </Button>
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <Card title={t.imports.tab.history} band bodyClassName="flex flex-col gap-3 p-4">
        {error && (
          <div className={ALERT_ERROR} role="alert">
            {localizeApiMessage(error)}
            <Button className="ml-2" onClick={reload}>
              {t.imports.common.retry}
            </Button>
          </div>
        )}
        {downloadError && (
          <div className={ALERT_ERROR} role="alert">
            {downloadError}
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
          searchPlaceholder={h.searchPlaceholder}
          emptyText={error ? h.loadFailed : h.empty}
          filters={
            <>
              <Field label={h.filter.type}>
                {(c) => (
                  <Select {...c} className="w-auto" value={filters.batchType} onChange={(e) => setFilter('batchType', e.target.value)}>
                      <option value="">{t.imports.common.all}</option>
                      {BATCH_TYPES.map((bt: BatchType) => (
                        <option key={bt} value={bt}>
                          {batchType(bt)}
                        </option>
                      ))}
                    </Select>
                )}
              </Field>
              <Field label={h.filter.from}>
                {(c) => (
                  <DateInput {...c} className="w-auto" value={filters.snapshotFrom} onChange={(value) => setFilter('snapshotFrom', value)} />
                )}
              </Field>
              <Field label={h.filter.to}>
                {(c) => (
                  <DateInput {...c} className="w-auto" value={filters.snapshotTo} onChange={(value) => setFilter('snapshotTo', value)} />
                )}
              </Field>
              <Field label={h.filter.importedBy}>
                {(c) => (
                  <Input
                    {...c}
                    className="w-44"
                    value={userInput}
                    onChange={(e) => setUserInput(e.target.value)}
                    onBlur={() => userInput.trim() !== filters.importedBy && setFilter('importedBy', userInput.trim())}
                    onKeyDown={(e) => e.key === 'Enter' && setFilter('importedBy', userInput.trim())}
                  />
                )}
              </Field>
              <Button
                onClick={() => {
                  setFilters(NO_FILTERS);
                  setUserInput('');
                  setQuery((q) => ({ ...q, page: 1 }));
                }}
              >
                {h.filter.clear}
              </Button>
            </>
          }
        />
      </Card>
      {selected && (
        <IssuesPanel
          key={selected.batchId}
          batch={selected}
          headingRef={reveal.targetRef}
          onClose={() => {
            setSelected(null);
            reveal.restore();
          }}
        />
      )}
      {viewing && <ImportFileViewer key={viewing.batchId} batch={viewing} onClose={() => setViewing(null)} />}
    </div>
  );
}
