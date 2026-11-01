// Tab "Bộ ngày chốt" (F03b, US-SUP-04, User Flow 2): chọn 5 file → Xem trước (không ghi) → Ghi (gửi lại 5 file, server kiểm lại).
// Nút Ghi chỉ bật khi bản xem trước của ĐÚNG bộ file đang chọn đủ 5 file, không lỗi; nạp bù (BR-38) phải tick xác nhận.
// Màn hình không tính gì: chỉ hiện số server trả.
import { useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n';
import { ALERT_OK, ALERT_WARN, BUTTON, BUTTON_PRIMARY, CARD } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, useImportFormat, type ErrorView } from './importUi';
import { importDailySet, previewDailySet, type BatchType, type DailySetPreview, type ImportDailySetResult, type RowIssue } from './importsApi';
import { IssueTable } from './IssueTable';

type Busy = 'preview' | 'commit' | null;
const PREVIEW_COLS = ['type', 'file', 'snapshotDate', 'cutoffDate', 'totalRows', 'validRows', 'skippedRows', 'errors', 'warnings', 'alreadyImported'] as const;
const RESULT_COLS = ['type', 'batch', 'file', 'inserted', 'replaced'] as const;

/** Gộp lỗi của các file thành một danh sách; cột "Sheet" mang cả loại file để lọc theo file, sheet. */
function flattenErrors(preview: DailySetPreview, label: (type: BatchType) => string): RowIssue[] {
  return preview.files.flatMap((f) => f.errors.map((e) => ({ ...e, sheet: `${label(f.batchType)} · ${e.sheet}` })));
}

export function DailySetTab({ onOpenHistory }: { onOpenHistory(): void }) {
  const { t } = useI18n();
  const { num, date, dateTime, batchType, rule } = useImportFormat();
  const d = t.imports.daily;
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<DailySetPreview | null>(null);
  const [result, setResult] = useState<ImportDailySetResult | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [confirmBackfill, setConfirmBackfill] = useState(false);

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    setFiles(Array.from(e.target.files ?? []));
    setPreview(null); // đổi bộ file thì bản xem trước cũ không còn đúng
    setResult(null);
    setError(null);
    setConfirmBackfill(false);
  }

  async function run(kind: Exclude<Busy, null>) {
    if (files.length === 0) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'preview') {
        setResult(null);
        setConfirmBackfill(false);
        setPreview(await previewDailySet(files));
      } else {
        setResult(await importDailySet(files, confirmBackfill));
        setPreview(null);
        setFiles([]);
        setConfirmBackfill(false);
        if (inputRef.current) inputRef.current.value = '';
      }
    } catch (err) {
      const view = describeError(err);
      if (view) setError(view);
    } finally {
      setBusy(null);
    }
  }

  const backfillBlocked = preview?.backfill != null && !confirmBackfill;
  const errors = preview ? flattenErrors(preview, batchType) : [];

  return (
    <div className="flex flex-col gap-4">
      <section className={`${CARD} flex flex-col gap-3 p-4`}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {d.introBefore} <strong>{d.introStrong}</strong> {d.introAfter} <em>On Hand (Cut off 06h DDMMYY)</em>, <em>Inventory Movement Report DDMMYY</em>,{' '}
          <em>PO Pending (Cut off 06h DDMMYY)</em>, <em>PO receipt DDMMYY-DDMMYY</em>, <em>TransferOrderInquiry…</em>. {d.introTail}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={onPick}
            disabled={busy !== null}
            className={FILE_INPUT_CLASS}
            aria-label={d.fileLabel}
          />
          <button type="button" className={BUTTON} disabled={files.length === 0 || busy !== null} onClick={() => run('preview')}>
            {busy === 'preview' ? t.imports.common.previewing : t.imports.common.preview}
          </button>
          <button
            type="button"
            className={BUTTON_PRIMARY}
            disabled={files.length === 0 || !preview?.canCommit || backfillBlocked || busy !== null}
            onClick={() => run('commit')}
          >
            {busy === 'commit' ? t.imports.common.writing : t.imports.common.writeData}
          </button>
        </div>
        {files.length > 0 && (
          <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300" aria-label={d.selectedFiles}>
            {files.map((f) => (
              <li key={f.name}>{f.name}</li>
            ))}
          </ul>
        )}
        {files.length > 0 && !preview && !error && <p className="text-xs text-slate-500 dark:text-slate-400">{d.hintPreview}</p>}
      </section>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={files.length === 0 || busy !== null} />}

      {preview && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <h2 className="font-semibold">{preview.snapshotDate ? d.previewTitleDate(date(preview.snapshotDate)) : d.previewTitle}</h2>

          {preview.setErrors.length > 0 && (
            <div className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300" role="alert">
              <p className="font-semibold">{d.setInvalid}</p>
              <ul className="mt-1 list-disc pl-5">
                {preview.setErrors.map((e) => (
                  <li key={e.message}>{e.message}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.backfill && (
            <div className={ALERT_WARN} role="alert">
              <p className="font-semibold">{d.backfillTitle}</p>
              <p>{d.backfillBody(date(preview.backfill.snapshotDate), date(preview.backfill.latestSnapshotDate))}</p>
              <label className="mt-2 flex items-center gap-2">
                <input type="checkbox" checked={confirmBackfill} onChange={(e) => setConfirmBackfill(e.target.checked)} disabled={busy !== null} />
                {d.backfillConfirm}
              </label>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  {PREVIEW_COLS.map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {d.previewCol[h]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.files.map((f) => (
                  <tr key={f.batchType} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2 font-medium">{batchType(f.batchType)}</td>
                    <td className="px-3 py-2">{f.fileName}</td>
                    <td className="px-3 py-2">{date(f.snapshotDate)}</td>
                    <td className="px-3 py-2">{date(f.cutoffDate)}</td>
                    <td className="px-3 py-2 text-right">{num(f.totalRows)}</td>
                    <td className="px-3 py-2 text-right">{num(f.validRows)}</td>
                    <td className="px-3 py-2 text-right">{num(f.skippedRows)}</td>
                    <td className="px-3 py-2 text-right">{num(f.errors.length)}</td>
                    <td className="px-3 py-2 text-right">{num(f.warnings.length)}</td>
                    <td className="px-3 py-2">
                      {f.alreadyImported ? `${dateTime(f.alreadyImported.importedAt)} (#${f.alreadyImported.batchId})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{d.previewNote}</p>

          {preview.canCommit && !backfillBlocked && <p className={ALERT_OK}>{d.ready}</p>}
          {errors.length > 0 && (
            <>
              <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">{d.rejected(num(errors.length))}</p>
              <IssueTable issues={errors} />
            </>
          )}
        </section>
      )}

      {result && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <p className={ALERT_OK}>
            {d.done(date(result.snapshotDate))}
            {result.backfill ? d.doneBackfill : ''}.
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  {RESULT_COLS.map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {d.resultCol[h]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.batches.map((b) => (
                  <tr key={b.batchType} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2 font-medium">{batchType(b.batchType)}</td>
                    <td className="px-3 py-2">#{b.batchId}</td>
                    <td className="px-3 py-2">{b.fileName}</td>
                    <td className="px-3 py-2 text-right">{num(b.insertedRows)}</td>
                    <td className="px-3 py-2 text-right">
                      {num(b.replacedRows)}
                      {b.batchType === 'TRANSFER' ? d.updatedSuffix : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="list-disc pl-5 text-sm text-slate-600 dark:text-slate-300">
            {result.newSuppliers > 0 && <li>{d.newSuppliers(num(result.newSuppliers))}</li>}
            {result.transferKeptNewerRows > 0 && <li>{d.keptNewer(num(result.transferKeptNewerRows))}</li>}
            <li>
              {d.crossCheck(num(result.quality.warnings))}
              {Object.entries(result.quality.byRule)
                .filter(([, n]) => n > 0)
                .map(([code, n]) => ` · ${rule(code)}: ${n}`)
                .join('')}
              {result.quality.skipped.length > 0 && d.crossCheckSkipped(result.quality.skipped.map((r) => rule(r)).join(', '))}.
            </li>
            <li>{d.pairWarnings(num(result.pairWarnings))}</li>
          </ul>
          <div>
            <button type="button" className={BUTTON} onClick={onOpenHistory}>
              {d.openHistory}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
