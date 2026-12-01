// Tab "Master Data" (F03a, plan TASK-B04): chọn file → Xem trước (không ghi) → Ghi (gửi lại file, server kiểm lại).
// Nút Ghi chỉ bật khi bản xem trước của ĐÚNG file đang chọn không có lỗi. Màn hình không tính gì: chỉ hiện số server trả.
import { StickyTableFrame } from '../ui/StickyTableFrame';
import { useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DropZone } from './DropZone';
import { ALERT_ERROR, ALERT_OK, ALERT_WARN } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, useImportFormat, type ErrorView } from './importUi';
import { importMasterData, previewMasterData, type ImportMasterDataResult, type MasterDataPreview } from './importsApi';
import { IssueTable } from './IssueTable';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';
import { helpLines } from '../ui/help/helpState';

const ENTITY_KEYS: (keyof ImportMasterDataResult['counts'])[] = ['factories', 'materials', 'suppliers', 'factoryMaterials'];
const RESULT_COLS = ['table', 'inFile', 'inserted', 'updated', 'unchanged', 'reactivated', 'deactivated'] as const;

type Busy = 'preview' | 'commit' | null;

export function MasterDataTab() {
  const { t } = useI18n();
  const { num, date, dateTime } = useImportFormat();
  const m = t.imports.master;
  const help = useHelp('imports.master');
  const [firstLine, ...moreLines] = helpLines(m.introAfter);
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<MasterDataPreview | null>(null);
  const [result, setResult] = useState<ImportMasterDataResult | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState<Busy>(null);

  function acceptFile(f: File | null) {
    setFile(f);
    setPreview(null); // đổi file thì bản xem trước cũ không còn đúng
    setResult(null);
    setError(null);
  }
  function onPick(e: ChangeEvent<HTMLInputElement>) {
    acceptFile(e.target.files?.[0] ?? null);
  }
  function onDropFiles(files: File[]) {
    if (inputRef.current) inputRef.current.value = ''; // chọn lại đúng file này bằng nút vẫn kích hoạt onChange
    acceptFile(files[0] ?? null); // B1: cùng đường với nút chọn file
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
      <Card title={t.imports.common.pickTitle} band bodyClassName="flex flex-col gap-3 p-4" actions={<HelpButton help={help} kind="usage" />}>
        <HelpPanel
          help={help}
          lines={[
            <>
              {m.introBefore} <strong>{m.introName}</strong> {firstLine}
            </>,
            ...moreLines,
          ]}
        />
        <DropZone multiple={false} disabled={busy !== null} onFiles={onDropFiles}>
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
          <Button disabled={!file || busy !== null} onClick={() => run('preview')}>
            {busy === 'preview' ? t.imports.common.previewing : t.imports.common.preview}
          </Button>
          <Button variant="primary" disabled={!file || !preview?.canCommit || busy !== null} onClick={() => run('commit')}>
            {busy === 'commit' ? t.imports.common.writing : t.imports.common.write}
          </Button>
        </div>
        </DropZone>
        {file && !preview && !error && <p className="text-xs text-fg-muted">{m.hintPreview}</p>}
      </Card>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={!file || busy !== null} />}

      {preview && (
        <Card title={t.imports.common.previewResult(preview.fileName)} band bodyClassName="flex flex-col gap-3 p-4">
          <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
            <div><dt className="text-fg-muted">{m.plants}</dt><dd className="font-semibold">{num(preview.sheetRows.plants)}</dd></div>
            <div><dt className="text-fg-muted">{m.items}</dt><dd className="font-semibold">{num(preview.sheetRows.items)}</dd></div>
            <div><dt className="text-fg-muted">{m.pairs}</dt><dd className="font-semibold">{num(preview.sheetRows.plantItems)}</dd></div>
            <div><dt className="text-fg-muted">{m.vendors}</dt><dd className="font-semibold">{num(preview.sheetRows.vendors)}</dd></div>
          </dl>
          {preview.alreadyImported && (
            <p role="status" className={ALERT_WARN}>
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
        </Card>
      )}

      {result && (
        <Card title={t.imports.common.resultTitle} band bodyClassName="flex flex-col gap-3 p-4">
          <p className={ALERT_OK}>{m.done(String(result.batchId), date(result.importDate), num(result.totalRows))}</p>
          <StickyTableFrame className="rounded-card border border-line">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-primary-tint text-primary">
                <tr>
                  {RESULT_COLS.map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-semibold">
                      {m.resultCol[h]}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ENTITY_KEYS.map((k) => {
                  const c = result.counts[k];
                  return (
                    <tr key={k} className="border-t border-line">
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
          </StickyTableFrame>
          <p className="text-xs text-fg-muted">{m.resultNote}</p>
        </Card>
      )}
    </div>
  );
}
