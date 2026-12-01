// Tab "Forecast" (F03b, US-SUP-03): chọn file RM Usage, (tuỳ chọn) đổi tháng nhu cầu → Xem trước → Ghi. Một file = một version;
// nạp lại cùng version thì thay (BR-15b). Nút Ghi chỉ bật khi bản xem trước của ĐÚNG file và tháng đang chọn không có lỗi.
import { useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DropZone } from './DropZone';
import { Field, Input } from '../ui/Field';
import { ALERT_ERROR, ALERT_OK, ALERT_WARN } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, useImportFormat, type ErrorView } from './importUi';
import { importForecast, previewForecast, type ForecastPreview, type ImportForecastResult } from './importsApi';
import { ForecastVersionsPanel } from './ForecastVersionsPanel';
import { IssueTable } from './IssueTable';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';
import { helpLines } from '../ui/help/helpState';

type Busy = 'preview' | 'commit' | null;

/** "2026-10-01" → "10/2026". */
const monthLabel = (ymd: string) => `${ymd.slice(5, 7)}/${ymd.slice(0, 4)}`;

/** Tab Forecast: khu nạp file (cần import.run) và khu "File dự báo đã nạp" (xem: import.view; chọn file chốt: import.run). */
export function ForecastTab({ onOpenHistory, canRun }: { onOpenHistory(): void; canRun: boolean }) {
  const [imports, setImports] = useState(0); // tăng sau mỗi lần nạp thành công để bảng file dự báo tải lại
  return (
    <div className="flex flex-col gap-4">
      {canRun && <ForecastUpload onOpenHistory={onOpenHistory} onImported={() => setImports((n) => n + 1)} />}
      <ForecastVersionsPanel canRun={canRun} refreshKey={imports} />
    </div>
  );
}

function ForecastUpload({ onOpenHistory, onImported }: { onOpenHistory(): void; onImported(): void }) {
  const { t } = useI18n();
  const { num, date, dateTime } = useImportFormat();
  const f = t.imports.forecast;
  const help = useHelp('imports.forecast');
  const after = helpLines(f.introAfter);
  const tail = helpLines(f.introTail);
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
  function onDropFiles(files: File[]) {
    if (inputRef.current) inputRef.current.value = '';
    setFile(files[0] ?? null); // B1: cùng đường với nút chọn file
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
        onImported();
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
      <Card title={t.imports.common.pickTitle} band bodyClassName="flex flex-col gap-3 p-4" actions={<HelpButton help={help} kind="usage" />}>
        {/* introAfter nhiều câu ("…gửi cuối mỗi tuần. Mỗi file là nhu cầu"): câu cuối của nó nối với chữ đậm và câu đầu của introTail. */}
        <HelpPanel
          help={help}
          lines={[
            <>
              {f.introBefore} <strong>{f.introName}</strong> {after[0]}
            </>,
            ...after.slice(1, -1),
            <>
              {after[after.length - 1]} <strong>{f.introStrong}</strong> {tail[0]}
            </>,
            ...tail.slice(1),
          ]}
        />
        <DropZone multiple={false} disabled={busy !== null} onFiles={onDropFiles}>
        <div className="flex flex-wrap items-end gap-2">
          <Field label={f.fileLabel}>
            {(c) => (
              <input
                {...c}
                ref={inputRef}
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                onChange={onPick}
                disabled={busy !== null}
                className={FILE_INPUT_CLASS}
              />
            )}
          </Field>
          <Field label={f.month}>
            {(c) => (
              <Input
                {...c}
                type="month"
                className="w-auto"
                value={periodMonth}
                disabled={busy !== null}
                onChange={(e) => {
                  setPeriodMonth(e.target.value);
                  reset();
                }}
              />
            )}
          </Field>
          <Button disabled={!file || busy !== null} onClick={() => run('preview')}>
            {busy === 'preview' ? t.imports.common.previewing : t.imports.common.preview}
          </Button>
          <Button variant="primary" disabled={!file || !preview?.canCommit || busy !== null} onClick={() => run('commit')}>
            {busy === 'commit' ? t.imports.common.writing : t.imports.common.write}
          </Button>
        </div>
        </DropZone>
        {file && !preview && !error && <p className="text-xs text-fg-muted">{f.hintPreview}</p>}
      </Card>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={!file || busy !== null} />}

      {preview && (
        <Card title={t.imports.common.previewResult(preview.fileName)} band bodyClassName="flex flex-col gap-3 p-4">
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div>
              <dt className="text-fg-muted">{f.versionDate}</dt>
              <dd className="font-semibold">{date(preview.snapshotDate)}</dd>
            </div>
            <div>
              <dt className="text-fg-muted">{f.week}</dt>
              <dd className="font-semibold">{preview.week ?? '—'}</dd>
            </div>
            <div>
              <dt className="text-fg-muted">{f.month}</dt>
              <dd className="font-semibold">{preview.periodMonth ? monthLabel(preview.periodMonth) : '—'}</dd>
            </div>
            <div>
              <dt className="text-fg-muted">{f.demandCells}</dt>
              <dd className="font-semibold">{num(preview.totalRows)}</dd>
            </div>
          </dl>
          {preview.alreadyImported && (
            <p role="status" className={ALERT_WARN}>
              {t.imports.common.alreadyImportedAt(dateTime(preview.alreadyImported.importedAt), String(preview.alreadyImported.batchId))} {f.reimportNote}
            </p>
          )}
          {preview.canCommit && preview.snapshotDate && preview.factories.length > 0 && (
            <p role="status" className="text-sm">
              {f.replaceScope(
                preview.factories.map((x) => x.factoryCode).join(', '),
                num(preview.factories.reduce((sum, x) => sum + x.replacedRows, 0)),
                date(preview.snapshotDate),
                preview.factories.reduce((sum, x) => sum + x.replacedRows, 0),
              )}
            </p>
          )}
          {preview.warnings.length > 0 && <p className="text-sm text-fg-muted">{f.pairWarnings(num(preview.warnings.length))}</p>}
          {preview.canCommit ? (
            <p className={ALERT_OK}>{f.noErrors(num(preview.validRows))}</p>
          ) : (
            <>
              <p role="alert" className={ALERT_ERROR}>
                {f.hasErrors(num(preview.errors.length), num(preview.errorRows))}
              </p>
              <IssueTable issues={preview.errors} />
            </>
          )}
        </Card>
      )}

      {result && (
        <Card title={t.imports.common.resultTitle} band bodyClassName="flex flex-col gap-3 p-4">
          <p className={ALERT_OK}>
            {f.done(String(result.batchId), date(result.versionDate), String(result.week), monthLabel(result.periodMonth), num(result.insertedRows))}
            {result.replacedRows > 0 ? f.replacedCells(num(result.replacedRows)) : ''}.
          </p>
          {result.warnings > 0 && <p className="text-sm text-fg-muted">{f.resultWarnings(num(result.warnings))}</p>}
          <div>
            <Button onClick={onOpenHistory}>
              {f.openHistory}
            </Button>
          </div>
        </Card>
      )}
    </div>
  );
}
