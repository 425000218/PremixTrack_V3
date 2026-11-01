// Tab "Master Data" (F03a, plan TASK-B04): chọn file → Xem trước (không ghi) → Ghi (gửi lại file, server kiểm lại).
// Nút Ghi chỉ bật khi bản xem trước của ĐÚNG file đang chọn không có lỗi. Màn hình không tính gì: chỉ hiện số server trả.
import { useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, useImportFormat, type ErrorView } from './importUi';
import { importMasterData, previewMasterData, type ImportMasterDataResult, type MasterDataPreview } from './importsApi';
import { IssueTable } from './IssueTable';

const ENTITY_KEYS: (keyof ImportMasterDataResult['counts'])[] = ['factories', 'materials', 'suppliers', 'factoryMaterials'];
const RESULT_COLS = ['table', 'inFile', 'inserted', 'updated', 'unchanged', 'reactivated', 'deactivated'] as const;

type Busy = 'preview' | 'commit' | null;

export function MasterDataTab() {
  const { t } = useI18n();
  const { num, date, dateTime } = useImportFormat();
  const m = t.imports.master;
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<MasterDataPreview | null>(null);
  const [result, setResult] = useState<ImportMasterDataResult | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    setFile(e.target.files?.[0] ?? null);
    setPreview(null); // đổi file thì bản xem trước cũ không còn đúng
    setResult(null);
    setError(null);
  }

  async function run(kind: Exclude<Busy, null>) {
    if (!file) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'preview') {
        setResult(null);
        setPreview(await previewMasterData(file));
      } else {
        setResult(await importMasterData(file));
        setPreview(null);
        setFile(null);
        if (inputRef.current) inputRef.current.value = '';
      }
    } catch (err) {
      const view = describeError(err); // 401: AuthProvider đưa về trang đăng nhập
      if (view) setError(view);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={`${CARD} flex flex-col gap-3 p-4`}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {m.introBefore} <strong>{m.introName}</strong> {m.introAfter}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={onPick}
            disabled={busy !== null}
            className={FILE_INPUT_CLASS}
            aria-label={m.fileLabel}
          />
          <button type="button" className={BUTTON} disabled={!file || busy !== null} onClick={() => run('preview')}>
            {busy === 'preview' ? t.imports.common.previewing : t.imports.common.preview}
          </button>
          <button type="button" className={BUTTON_PRIMARY} disabled={!file || !preview?.canCommit || busy !== null} onClick={() => run('commit')}>
            {busy === 'commit' ? t.imports.common.writing : t.imports.common.write}
          </button>
        </div>
        {file && !preview && !error && <p className="text-xs text-slate-500 dark:text-slate-400">{m.hintPreview}</p>}
      </section>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={!file || busy !== null} />}

      {preview && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <h2 className="font-semibold">{t.imports.common.previewResult(preview.fileName)}</h2>
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div><dt className="text-slate-500 dark:text-slate-400">{m.plants}</dt><dd className="font-semibold">{num(preview.sheetRows.plants)}</dd></div>
            <div><dt className="text-slate-500 dark:text-slate-400">{m.items}</dt><dd className="font-semibold">{num(preview.sheetRows.items)}</dd></div>
            <div><dt className="text-slate-500 dark:text-slate-400">{m.pairs}</dt><dd className="font-semibold">{num(preview.sheetRows.plantItems)}</dd></div>
            <div><dt className="text-slate-500 dark:text-slate-400">{m.vendors}</dt><dd className="font-semibold">{num(preview.sheetRows.vendors)}</dd></div>
          </dl>
          {preview.alreadyImported && (
            <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
              {t.imports.common.alreadyImportedAt(dateTime(preview.alreadyImported.importedAt), String(preview.alreadyImported.batchId))} {m.reimportNote}
            </p>
          )}
          {preview.canCommit ? (
            <p className={ALERT_OK}>{m.noErrors(num(preview.totalRows))}</p>
          ) : (
            <>
              <p className={ALERT_ERROR}>{m.hasErrors(num(preview.errors.length), num(preview.errorRows))}</p>
              <IssueTable issues={preview.errors} />
            </>
          )}
        </section>
      )}

      {result && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <p className={ALERT_OK}>{m.done(String(result.batchId), date(result.importDate), num(result.totalRows))}</p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  {RESULT_COLS.map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {m.resultCol[h]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ENTITY_KEYS.map((k) => {
                  const c = result.counts[k];
                  return (
                    <tr key={k} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-2">{m.entity[k]}</td>
                      {[c.inFile, c.inserted, c.updated, c.unchanged, c.reactivated, c.deactivated].map((n, i) => (
                        <td key={i} className="px-3 py-2 text-right">
                          {num(n)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">{m.resultNote}</p>
        </section>
      )}
    </div>
  );
}
