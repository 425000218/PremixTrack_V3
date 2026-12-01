// Hộp xem nội dung file gốc của một lần nạp (US-SUP-12, AC-SUP-12.3, AC-SUP-12.5; theo ExcelViewerModal của bản FE TASK-046).
// Server đọc file, tách tiêu đề, lọc theo ô tìm và cắt trang (Tất cả / 50 / 20 / 10); bảng chỉ hiển thị. Ô là giá trị thô (không công thức).
// Nhiều sheet → ô chọn sheet. File không còn trên máy chủ (404) → báo rõ, không lỗi trang. Có nút tải file gốc ngay trong hộp.
import { useMemo, useState } from 'react';
import { ApiError, localizeApiMessage, type PageMeta } from '../api/client';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Dialog } from '../ui/Dialog';
import { Field, Select } from '../ui/Field';
import { ALERT_ERROR } from '../ui/styles';
import { useImportFormat } from './importUi';
import { downloadImportFile, getImportFileContent, type ImportBatch, type ImportFileContent, type SheetRow } from './importsApi';
import { useServerList } from './HistoryTab';
import { cellText, headerLabel } from './importFileViewerLogic';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

export function ImportFileViewer({ batch, onClose }: { batch: Pick<ImportBatch, 'batchId' | 'batchType' | 'fileName' | 'snapshotDate'>; onClose(): void }) {
  const { t } = useI18n();
  const f = t.imports.history.file;
  const help = useHelp('imports.file-viewer');
  const { date, batchType } = useImportFormat();
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY });
  const [sheet, setSheet] = useState('');
  const [content, setContent] = useState<ImportFileContent | null>(null);
  const [missing, setMissing] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const queryString = useMemo(() => toQueryString(query, { sheet }), [query, sheet]);

  const { rows, meta, loading, error, reload } = useServerList<SheetRow>(
    async (signal): Promise<{ data: SheetRow[]; meta?: PageMeta }> => {
      try {
        const res = await getImportFileContent(batch.batchId, queryString, signal);
        setMissing(false);
        setContent(res.data);
        return { data: res.data.rows, meta: res.meta };
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) setMissing(true);
        throw err;
      }
    },
    [batch.batchId, queryString],
  );

  const columns: Column<SheetRow>[] = useMemo(() => {
    const count = content?.columnCount ?? 0;
    return [
      { key: 'rowNumber', label: f.rowNumber, render: (r) => r.rowNumber, className: 'text-right tabular-nums text-fg-muted' },
      ...Array.from({ length: count }, (_, i): Column<SheetRow> => ({
        key: `c${i}`,
        label: headerLabel(content?.header ?? null, i),
        render: (r) => cellText(r.cells[i] ?? null),
        className: 'max-w-80 truncate',
      })),
    ];
  }, [content, f.rowNumber]);

  const download = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      await downloadImportFile(batch);
    } catch (err) {
      setDownloadError(err instanceof ApiError && err.status === 404 ? f.missing : f.downloadFailed(String(batch.batchId)));
    } finally {
      setDownloading(false);
    }
  };

  const sheets = content?.sheets ?? [];
  return (
    <Dialog title={f.title(String(batch.batchId))} onClose={onClose} full>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="min-w-0 text-sm text-fg-muted">
          <span className="font-medium break-all text-fg">{batch.fileName}</span>
          {` · ${batchType(batch.batchType)} · ${date(batch.snapshotDate)}`}
        </p>
        <span className="flex flex-wrap items-center gap-2">
          {!missing && <HelpButton help={help} />}
          <Button size="sm" onClick={download} loading={downloading} disabled={missing}>
            {f.download}
          </Button>
        </span>
        {!missing && <HelpPanel help={help} lines={[f.rawNote]} className="basis-full" />}
      </div>
      {downloadError && (
        <div className={ALERT_ERROR} role="alert">
          {downloadError}
        </div>
      )}
      {missing ? (
        <div className={ALERT_ERROR} role="alert">
          {f.missing}
        </div>
      ) : (
        <>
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
            rowKey={(r) => r.rowNumber}
            meta={meta}
            query={query}
            onQueryChange={setQuery}
            loading={loading}
            searchPlaceholder={f.search}
            emptyText={error ? t.imports.history.loadFailed : f.empty}
            filters={
              sheets.length > 1 ? (
                <Field label={f.sheet}>
                  {(c) => (
                    <Select
                      {...c}
                      className="w-auto max-w-56"
                      value={content?.activeSheet ?? ''}
                      onChange={(e) => {
                        setSheet(e.target.value);
                        setQuery((q) => ({ ...q, page: 1, search: '' }));
                      }}
                    >
                      {sheets.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              ) : undefined
            }
          />
        </>
      )}
    </Dialog>
  );
}
