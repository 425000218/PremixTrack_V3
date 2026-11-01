// Tab "Forecast" (F03b, US-SUP-03): chọn file RM Usage, (tuỳ chọn) đổi tháng nhu cầu → Xem trước → Ghi. Một file = một version;
// nạp lại cùng version thì thay (BR-15b). Nút Ghi chỉ bật khi bản xem trước của ĐÚNG file và tháng đang chọn không có lỗi.
import { useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n';
import { ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, useImportFormat, type ErrorView } from './importUi';
import { importForecast, previewForecast, type ForecastPreview, type ImportForecastResult } from './importsApi';
import { IssueTable } from './IssueTable';

type Busy = 'preview' | 'commit' | null;

/** "2026-10-01" → "10/2026". */
const monthLabel = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

export function ForecastTab({ onOpenHistory }: { onOpenHistory(): void }) {
  const { t } = useI18n();
  const { num, date, dateTime } = useImportFormat();
  const f = t.imports.forecast;
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [periodMonth, setPeriodMonth] = useState(''); // YYYY-MM; rỗng = tháng chứa ngày lập
  const [preview, setPreview] = useState<ForecastPreview | null>(null);
  const [result, setResult] = useState<ImportForecastResult | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  function reset() {
    setPreview(null); // đổi file hoặc tháng thì bản xem trước cũ không còn đúng
    setResult(null);
    setError(null);
  }

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    setFile(e.target.files?.[0] ?? null);
    reset();
  }

  async function run(kind: Exclude<Busy, null>) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'preview') {
        setResult(null);
        setPreview(await previewForecast(file, periodMonth));
      } else {
        setResult(await importForecast(file, periodMonth));
        setPreview(null);
        setFile(null);
        if (inputRef.current) inputRef.current.value = '';
      }
    } catch (err) {
      const view = describeError(err);
      if (view) setError(view);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={`${CARD} flex flex-col gap-3 p-4`}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {f.introBefore} <strong>{f.introName}</strong> {f.introAfter} <strong>{f.introStrong}</strong> {f.introTail}
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            {f.fileLabel}
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={onPick}
              disabled={busy !== null}
              className={FILE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {f.month}
            <input
              type="month"
              className={`${INPUT} w-auto`}
              value={periodMonth}
              disabled={busy !== null}
              onChange={(e) => {
                setPeriodMonth(e.target.value);
                reset();
              }}
            />
          </label>
          <button type="button" className={BUTTON} disabled={!file || busy !== null} onClick={() => run('preview')}>
            {busy === 'preview' ? t.imports.common.previewing : t.imports.common.preview}
          </button>
          <button type="button" className={BUTTON_PRIMARY} disabled={!file || !preview?.canCommit || busy !== null} onClick={() => run('commit')}>
            {busy === 'commit' ? t.imports.common.writing : t.imports.common.write}
          </button>
        </div>
        {file && !preview && !error && <p className="text-xs text-slate-500 dark:text-slate-400">{f.hintPreview}</p>}
      </section>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={!file || busy !== null} />}

      {preview && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <h2 className="font-semibold">{t.imports.common.previewResult(preview.fileName)}</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{f.versionDate}</dt>
              <dd className="font-semibold">{date(preview.snapshotDate)}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{f.week}</dt>
              <dd className="font-semibold">{preview.week ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{f.month}</dt>
              <dd className="font-semibold">{preview.periodMonth ? monthLabel(preview.periodMonth) : '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">{f.demandCells}</dt>
              <dd className="font-semibold">{num(preview.totalRows)}</dd>
            </div>
          </dl>
          {preview.alreadyImported && (
            <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
              {t.imports.common.alreadyImportedAt(dateTime(preview.alreadyImported.importedAt), String(preview.alreadyImported.batchId))} {f.reimportNote}
            </p>
          )}
          {preview.warnings.length > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">{f.pairWarnings(num(preview.warnings.length))}</p>}
          {preview.canCommit ? (
            <p className={ALERT_OK}>{f.noErrors(num(preview.validRows))}</p>
          ) : (
            <>
              <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
                {f.hasErrors(num(preview.errors.length), num(preview.errorRows))}
              </p>
              <IssueTable issues={preview.errors} />
            </>
          )}
        </section>
      )}

      {result && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <p className={ALERT_OK}>
            {f.done(String(result.batchId), date(result.versionDate), String(result.week), monthLabel(result.periodMonth), num(result.insertedRows))}
            {result.replacedRows > 0 ? f.replacedCells(num(result.replacedRows)) : ''}.
          </p>
          {result.warnings > 0 && <p className="text-sm text-slate-600 dark:text-slate-300">{f.resultWarnings(num(result.warnings))}</p>}
          <div>
            <button type="button" className={BUTTON} onClick={onOpenHistory}>
              {f.openHistory}
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
