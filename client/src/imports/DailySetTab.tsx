// Tab "Bộ ngày chốt" (F03b, US-SUP-04, User Flow 2): chọn 5 file → Xem trước (không ghi) → Ghi (gửi lại 5 file, server kiểm lại).
// Nút Ghi chỉ bật khi bản xem trước của ĐÚNG bộ file đang chọn đủ 5 file, không lỗi; nạp bù (BR-38) phải tick xác nhận.
// Màn hình không tính gì: chỉ hiện số server trả.
// UI-8 (AC-SUP-04.41 → .45): khối "Bộ 5 file" (bảng loại file + lần nạp gần nhất), khối "Nạp bộ mới" có tab nguồn (File Excel / Thư mục máy chủ / Lấy từ ERP),
// nút "Ghi dữ liệu" nằm ở khối xem trước (dùng chung cho cả ba nguồn), lỗi theo dòng gập trong FoldBlock. Luồng nghiệp vụ không đổi.
import { StickyTableFrame } from '../ui/StickyTableFrame';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DropZone } from './DropZone';
import { ErpConnectionDetails } from './ErpConnectionDetails';
import { ErpPullCard } from './ErpPullCard';
import { FolderPullCard } from './FolderPullCard';
import { ALERT_ERROR, ALERT_OK, ALERT_WARN } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, useImportFormat, type ErrorView } from './importUi';
import {
  getErpStatus,
  getFolderDates,
  importFolderDailySet,
  previewFolderDailySet,
  type FolderDate,
  type FolderDailySetPreview,
  importDailySet,
  importErpDailySet,
  previewDailySet,
  previewErpDailySet,
  type BatchType,
  type DailySetPreview,
  type ErpConnection,
  type ErpDailySetPreview,
  type ErpStatus,
  type ImportDailySetResult,
  type RowIssue,
} from './importsApi';
import { IssueTable } from './IssueTable';
import { DailyFileTable } from './DailyFileTable';
import { FoldBlock } from '../position/FoldBlock';
import { TabPanel, Tabs, type TabItem } from '../ui/Tabs';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

type Busy = 'preview' | 'commit' | 'erp' | 'folder' | null;
/** UI-8 (AC-SUP-04.43): ba cách nạp bộ ngày chốt là ba tab của một khối, thay ba khối xếp chồng. */
type SourceTab = 'file' | 'folder' | 'erp';
/** Bảng lỗi theo dòng mở sẵn khi ít lỗi; nhiều hơn thì gập, tiêu đề vẫn ghi số lỗi (AC-SUP-04.44). */
const ISSUES_OPEN_MAX = 10;
const CARD_BODY = 'flex flex-col gap-3 px-5 pt-3 pb-5 max-md:px-4';
/** Bộ file đang xem trước lấy từ ERP (B3) hoặc thư mục máy chủ (B2): ghi lại ngày và SHA-256 để gửi khi ghi. Không lẫn với file chọn bằng nút hoặc thả. */
interface PullSource {
  kind: 'erp' | 'folder';
  /** Nguồn ERP đã dùng ở lần xem trước (ghi dùng đúng nguồn này); thư mục: rỗng. */
  sourceId: string;
  label: string;
  host: string;
  date: string;
  checksums: Record<string, string>;
}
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
  const setHelp = useHelp('imports.daily-set');
  const previewHelp = useHelp('imports.daily-preview');
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [preview, setPreview] = useState<DailySetPreview | null>(null);
  const [result, setResult] = useState<ImportDailySetResult | null>(null);
  const [error, setError] = useState<ErrorView | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [confirmBackfill, setConfirmBackfill] = useState(false);
  const [erpStatus, setErpStatus] = useState<ErpStatus | null>(null);
  const [erpDate, setErpDate] = useState('');
  const [erpSourceId, setErpSourceId] = useState(''); // '' = nguồn mặc định của server
  const [source, setSource] = useState<PullSource | null>(null);
  const [connection, setConnection] = useState<ErpConnection | null>(null); // chỉ có khi server trả (server tự quyết theo quyền)
  const [folderDates, setFolderDates] = useState<FolderDate[] | null>(null);
  const [folderDate, setFolderDate] = useState('');
  const [folderIgnored, setFolderIgnored] = useState<{ name: string; reason: string }[]>([]);
  const [sourceTab, setSourceTab] = useState<SourceTab>('file');
  const [historyKey, setHistoryKey] = useState(0); // tăng sau mỗi lần ghi xong để bảng 5 loại file tải lại lần nạp gần nhất
  const [issuesToggle, setIssuesToggle] = useState<{ of: DailySetPreview; open: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    getErpStatus()
      .then((st) => {
        if (!alive) return;
        setErpStatus(st);
        setErpSourceId(st.defaultSourceId ?? '');
      })
      .catch(() => undefined); // không lấy được trạng thái thì ẩn khối ERP, nạp bằng file vẫn dùng bình thường
    getFolderDates()
      .then((list) => alive && setFolderDates(list))
      .catch(() => undefined); // lỗi quyền hoặc đọc đĩa: ẩn khối thư mục, các cách nạp khác vẫn dùng được
    return () => {
      alive = false;
    };
  }, []);

  function onPick(e: ChangeEvent<HTMLInputElement>) {
    acceptFiles(Array.from(e.target.files ?? []));
  }
  function onDropFiles(dropped: File[]) {
    if (inputRef.current) inputRef.current.value = '';
    acceptFiles(dropped); // B1: cùng đường với nút chọn file (thay bộ đã chọn)
  }
  function acceptFiles(next: File[]) {
    setFiles(next);
    setSource(null);
    setConnection(null);
    setFolderIgnored([]); // đổi sang nguồn file thì bản xem trước từ ERP không còn đúng
    setPreview(null); // đổi bộ file thì bản xem trước cũ không còn đúng
    setResult(null);
    setError(null);
    setConfirmBackfill(false);
  }

  /** B3: lấy bộ file từ ERP theo ngày xuất rồi xem trước (không ghi). Thay bộ file đã chọn bằng nút, nếu có. */
  async function pullFromErp(date: string, sourceId: string = erpSourceId) {
    setBusy('erp');
    setError(null);
    setResult(null);
    setConfirmBackfill(false);
    try {
      const p: ErpDailySetPreview = await previewErpDailySet(date, sourceId);
      setFiles([]);
      if (inputRef.current) inputRef.current.value = '';
      setPreview(p);
      setConnection(p.connection ?? null);
      setFolderIgnored([]);
      setSource({ kind: 'erp', sourceId: p.erp.sourceId, label: p.erp.label, host: p.erp.host ?? '', date: p.erp.date, checksums: Object.fromEntries(p.erp.files.map((f) => [f.type, f.sha256])) });
    } catch (err) {
      const view = describeError(err);
      if (view) setError(view);
    } finally {
      setBusy(null);
    }
  }

  /** B3b: đổi nguồn ERP khi đang có bản xem trước từ ERP thì xóa bản xem trước (phải xem trước lại), như đổi file. */
  function changeErpSource(id: string) {
    setErpSourceId(id);
    if (source?.kind === 'erp' && source.sourceId !== id) {
      setSource(null);
      setPreview(null);
      setResult(null);
      setConnection(null);
      setConfirmBackfill(false);
      setError(null);
    }
  }

  /** B2: đọc thư mục ngày ở máy chủ rồi xem trước (không ghi). Thay bộ file đã chọn bằng nút, nếu có. */
  async function pullFromFolder(date: string) {
    setBusy('folder');
    setError(null);
    setResult(null);
    setConfirmBackfill(false);
    try {
      const p: FolderDailySetPreview = await previewFolderDailySet(date);
      setFiles([]);
      if (inputRef.current) inputRef.current.value = '';
      setPreview(p);
      setConnection(null);
      setFolderIgnored(p.folder.ignored);
      setSource({ kind: 'folder', sourceId: '', label: '', host: '', date: p.folder.date, checksums: Object.fromEntries(p.folder.files.map((f) => [f.type, f.sha256])) });
    } catch (err) {
      const view = describeError(err);
      if (view) setError(view);
    } finally {
      setBusy(null);
    }
  }

  async function run(kind: Exclude<Busy, null>) {
    if (source && kind === 'preview') return source.kind === 'erp' ? pullFromErp(source.date, source.sourceId) : pullFromFolder(source.date);
    if (files.length === 0 && !source) return;
    setBusy(kind);
    setError(null);
    try {
      if (kind === 'preview') {
        setResult(null);
        setConfirmBackfill(false);
        setPreview(await previewDailySet(files));
      } else {
        const erpResult = source?.kind === 'erp' ? await importErpDailySet(source.date, source.checksums, confirmBackfill, source.sourceId) : null;
        setConnection(erpResult?.connection ?? null);
        setResult(
          erpResult
            ? erpResult
            : source?.kind === 'folder'
              ? await importFolderDailySet(source.date, source.checksums, confirmBackfill)
              : await importDailySet(files, confirmBackfill),
        );
        setPreview(null);
        setFiles([]);
        setSource(null);
        setConfirmBackfill(false);
        setHistoryKey((k) => k + 1);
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

  // Tab nguồn chỉ hiện khi biết trạng thái nguồn đó (như khối cũ: chưa biết hoặc lỗi thì ẩn, nạp bằng file vẫn dùng được).
  const sourceTabs: TabItem<SourceTab>[] = [
    { id: 'file', label: d.source.file },
    ...(folderDates !== null ? [{ id: 'folder' as const, label: d.source.folder }] : []),
    ...(erpStatus !== null ? [{ id: 'erp' as const, label: d.source.erp }] : []),
  ];
  const issuesOpen = issuesToggle?.of === preview ? issuesToggle.open : errors.length <= ISSUES_OPEN_MAX;

  return (
    <div className="flex flex-col gap-4">
      <Card title={d.setTitle} bodyClassName={CARD_BODY} actions={<HelpButton help={setHelp} />}>
        <HelpPanel help={setHelp} lines={[d.introTail]} />
        <DailyFileTable reloadKey={historyKey} />
      </Card>

      <Card title={d.source.title} bodyClassName={CARD_BODY}>
        <Tabs<SourceTab> label={d.source.label} idPrefix="daily-source" active={sourceTab} onChange={setSourceTab} tabs={sourceTabs} />
        {sourceTab === 'file' && (
          <TabPanel idPrefix="daily-source" id="file">
            <div className="flex flex-col gap-3">
              <DropZone multiple disabled={busy !== null} onFiles={onDropFiles}>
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
                  <Button disabled={files.length === 0 || busy !== null} onClick={() => run('preview')} className="max-md:min-h-10">
                    {busy === 'preview' ? t.imports.common.previewing : t.imports.common.preview}
                  </Button>
                </div>
              </DropZone>
              {files.length > 0 && (
                <ul className="list-disc pl-5 text-xs text-fg-muted" aria-label={d.selectedFiles}>
                  {files.map((f) => (
                    <li key={f.name}>{f.name}</li>
                  ))}
                </ul>
              )}
              {files.length > 0 && !preview && !error && <p className="text-xs text-fg-muted">{d.hintPreview}</p>}
            </div>
          </TabPanel>
        )}
        {sourceTab === 'folder' && (
          <TabPanel idPrefix="daily-source" id="folder">
            <FolderPullCard dates={folderDates} value={folderDate} onChange={setFolderDate} busy={busy === 'folder'} disabled={busy !== null} onPull={() => pullFromFolder(folderDate)} />
          </TabPanel>
        )}
        {sourceTab === 'erp' && (
          <TabPanel idPrefix="daily-source" id="erp">
            <ErpPullCard status={erpStatus} sourceId={erpSourceId} onSource={changeErpSource} dateValue={erpDate} onDate={setErpDate} busy={busy === 'erp'} disabled={busy !== null} onPull={() => pullFromErp(erpDate)} />
          </TabPanel>
        )}
      </Card>

      {error && <ErrorAlert error={error} onRetry={() => (source || files.length > 0 ? run('preview') : folderDate ? pullFromFolder(folderDate) : erpDate ? pullFromErp(erpDate) : undefined)} disabled={(files.length === 0 && !source && erpDate === '' && folderDate === '') || busy !== null} />}

      {preview && (
        <Card title={preview.snapshotDate ? d.previewTitleDate(date(preview.snapshotDate)) : d.previewTitle} bodyClassName={CARD_BODY} actions={<HelpButton help={previewHelp} />}>
          <HelpPanel help={previewHelp} lines={[d.previewNote]} />

          {source?.kind === 'erp' && <p className="text-xs text-fg-muted">{d.erp.sourceNote(source.label, source.host, date(source.date))}</p>}
          {source?.kind === 'folder' && (
            <div className="flex flex-col gap-1 text-xs text-fg-muted">
              <p>{d.folder.sourceNote(date(source.date))}</p>
              {folderIgnored.length > 0 && (
                <ul className="list-disc pl-5" aria-label={d.folder.ignoredTitle}>
                  {folderIgnored.map((i) => (
                    <li key={i.name}>{d.folder.ignored(i.name, d.folder.reason[i.reason as keyof typeof d.folder.reason] ?? i.reason)}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {preview.setErrors.length > 0 && (
            <div className={ALERT_ERROR} role="alert">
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

          <StickyTableFrame className="rounded-card border border-line">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-surface-muted text-fg-muted">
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
                  <tr key={f.batchType} className="border-t border-line">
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
          </StickyTableFrame>

          {/* Nút Ghi ở khối xem trước: dùng chung cho cả ba nguồn (file, thư mục, ERP), chỉ bật khi bản xem trước của đúng bộ đang chọn hợp lệ. */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1 basis-64">
              {preview.canCommit && !backfillBlocked && <p className={ALERT_OK}>{d.ready}</p>}
              {errors.length > 0 && <p role="alert" className={ALERT_ERROR}>{d.rejected(num(errors.length))}</p>}
            </div>
            <Button variant="primary" disabled={(files.length === 0 && !source) || !preview.canCommit || backfillBlocked || busy !== null} onClick={() => run('commit')} className="max-md:min-h-10">
              {busy === 'commit' ? t.imports.common.writing : t.imports.common.writeData}
            </Button>
          </div>
          {errors.length > 0 && (
            <div className="border-t border-line">
              <FoldBlock
                title={d.issuesTitle}
                summary={d.issuesSummary(num(errors.length))}
                open={issuesOpen}
                onToggle={() => setIssuesToggle({ of: preview, open: !issuesOpen })}
              >
                <IssueTable issues={errors} />
              </FoldBlock>
            </div>
          )}
        </Card>
      )}

      {result && (
        <Card title={t.imports.common.resultTitle} bodyClassName={CARD_BODY}>
          <p className={ALERT_OK}>
            {d.done(date(result.snapshotDate))}
            {result.backfill ? d.doneBackfill : ''}.
          </p>
          <StickyTableFrame className="rounded-card border border-line">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-surface-muted text-fg-muted">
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
                  <tr key={b.batchType} className="border-t border-line">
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
          </StickyTableFrame>
          <ul className="list-disc pl-5 text-sm text-fg-muted">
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
            <Button onClick={onOpenHistory}>
              {d.openHistory}
            </Button>
          </div>
        </Card>
      )}

      {connection && <ErpConnectionDetails key={connection.calls.map((c) => c.path).join('|') + connection.calls.length} connection={connection} />}
    </div>
  );
}
