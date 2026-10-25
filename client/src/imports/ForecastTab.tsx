// Tab "Forecast" (F03b, US-SUP-03): chọn file RM Usage, (tuỳ chọn) đổi tháng nhu cầu → Xem trước → Ghi. Một file = một version;
// nạp lại cùng version thì thay (BR-15b). Nút Ghi chỉ bật khi bản xem trước của ĐÚNG file và tháng đang chọn không có lỗi.
import { useRef, useState, type ChangeEvent } from 'react';
import { ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, formatDate, formatDateTime, NUMBER, type ErrorView } from './importUi';
import { importForecast, previewForecast, type ForecastPreview, type ImportForecastResult } from './importsApi';
import { IssueTable } from './IssueTable';

type Busy = 'preview' | 'commit' | null;

/** "2026-10-01" → "10/2026". */
const monthLabel = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

export function ForecastTab({ onOpenHistory }: { onOpenHistory(): void }) {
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
          File <strong>Week NN YYYY Logistic constraints &amp; RM usages DDMMYYYY.xlsx</strong> (sheet RM Usage), gửi cuối mỗi tuần. Mỗi file là nhu cầu{' '}
          <strong>một tháng</strong> và là một version (ngày lập trong tên file). Tháng nhu cầu mặc định là tháng chứa ngày lập; chọn tháng khác khi file gửi
          cuối tháng là nhu cầu tháng sau. Nạp lại cùng version thì thay.
        </p>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-sm">
            File Forecast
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
            Tháng nhu cầu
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
            {busy === 'preview' ? 'Đang kiểm…' : 'Xem trước'}
          </button>
          <button type="button" className={BUTTON_PRIMARY} disabled={!file || !preview?.canCommit || busy !== null} onClick={() => run('commit')}>
            {busy === 'commit' ? 'Đang ghi…' : 'Ghi'}
          </button>
        </div>
        {file && !preview && !error && <p className="text-xs text-slate-500 dark:text-slate-400">Bấm "Xem trước" để kiểm file trước khi ghi.</p>}
      </section>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={!file || busy !== null} />}

      {preview && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <h2 className="font-semibold">Kết quả xem trước: {preview.fileName}</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Ngày lập (version)</dt>
              <dd className="font-semibold">{formatDate(preview.snapshotDate)}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Tuần</dt>
              <dd className="font-semibold">{preview.week ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Tháng nhu cầu</dt>
              <dd className="font-semibold">{preview.periodMonth ? monthLabel(preview.periodMonth) : '—'}</dd>
            </div>
            <div>
              <dt className="text-slate-500 dark:text-slate-400">Ô nhu cầu</dt>
              <dd className="font-semibold">{NUMBER.format(preview.totalRows)}</dd>
            </div>
          </dl>
          {preview.alreadyImported && (
            <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
              File có cùng nội dung đã nạp lúc {formatDateTime(preview.alreadyImported.importedAt)} (lần nạp #{preview.alreadyImported.batchId}). Ghi lại sẽ thay
              version đó.
            </p>
          )}
          {preview.warnings.length > 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {NUMBER.format(preview.warnings.length)} cảnh báo: cặp nhà máy – NL có trong Master nhưng không có trong Plant Items (vẫn nạp).
            </p>
          )}
          {preview.canCommit ? (
            <p className={ALERT_OK}>Không có lỗi: {NUMBER.format(preview.validRows)} ô nhu cầu sẵn sàng ghi. Bấm "Ghi" để nạp.</p>
          ) : (
            <>
              <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
                {NUMBER.format(preview.errors.length)} lỗi ở {NUMBER.format(preview.errorRows)} dòng. File bị từ chối cả file, chưa ghi gì: sửa file rồi xem
                trước lại.
              </p>
              <IssueTable issues={preview.errors} />
            </>
          )}
        </section>
      )}

      {result && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <p className={ALERT_OK}>
            Đã nạp Forecast (lần nạp #{result.batchId}): version {formatDate(result.versionDate)}, tuần {result.week}, nhu cầu tháng{' '}
            {monthLabel(result.periodMonth)}. Ghi {NUMBER.format(result.insertedRows)} ô
            {result.replacedRows > 0 ? `, thay ${NUMBER.format(result.replacedRows)} ô của version cũ` : ''}.
          </p>
          {result.warnings > 0 && (
            <p className="text-sm text-slate-600 dark:text-slate-300">{NUMBER.format(result.warnings)} cảnh báo cặp ngoài Plant Items, xem ở lịch sử nạp.</p>
          )}
          <div>
            <button type="button" className={BUTTON} onClick={onOpenHistory}>
              Xem lịch sử nạp
            </button>
          </div>
        </section>
      )}
    </div>
  );
}
