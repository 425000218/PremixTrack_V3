// Tab "Bộ ngày chốt" (F03b, US-SUP-04, User Flow 2): chọn 5 file → Xem trước (không ghi) → Ghi (gửi lại 5 file, server kiểm lại).
// Nút Ghi chỉ bật khi bản xem trước của ĐÚNG bộ file đang chọn đủ 5 file, không lỗi; nạp bù (BR-38) phải tick xác nhận.
// Màn hình không tính gì: chỉ hiện số server trả.
import { useRef, useState, type ChangeEvent } from 'react';
import { ALERT_OK, ALERT_WARN, BUTTON, BUTTON_PRIMARY, CARD } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, formatDate, formatDateTime, BATCH_TYPE_LABEL, NUMBER, RULE_LABEL, type ErrorView } from './importUi';
import { importDailySet, previewDailySet, type DailySetPreview, type ImportDailySetResult, type RowIssue } from './importsApi';
import { IssueTable } from './IssueTable';

type Busy = 'preview' | 'commit' | null;

/** Gộp lỗi của các file thành một danh sách; cột "Sheet" mang cả loại file để lọc theo file, sheet. */
function flattenErrors(preview: DailySetPreview): RowIssue[] {
  return preview.files.flatMap((f) => f.errors.map((e) => ({ ...e, sheet: `${BATCH_TYPE_LABEL[f.batchType]} · ${e.sheet}` })));
}

export function DailySetTab({ onOpenHistory }: { onOpenHistory(): void }) {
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
  const errors = preview ? flattenErrors(preview) : [];

  return (
    <div className="flex flex-col gap-4">
      <section className={`${CARD} flex flex-col gap-3 p-4`}>
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Chọn <strong>đủ 5 file</strong> ERP của một ngày chốt: <em>On Hand (Cut off 06h DDMMYY)</em>, <em>Inventory Movement Report DDMMYY</em>,{' '}
          <em>PO Pending (Cut off 06h DDMMYY)</em>, <em>PO receipt DDMMYY-DDMMYY</em>, <em>TransferOrderInquiry…</em>. File ghi cut-off ngày D là số cuối
          ngày D−1, nên ngày chốt đề xuất là D−1. Cả bộ được ghi trong một lần: lỗi giữa chừng thì không ghi gì. Nạp lại cùng ngày chốt sẽ thay dữ liệu cũ.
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
            aria-label="Chọn 5 file của bộ ngày chốt"
          />
          <button type="button" className={BUTTON} disabled={files.length === 0 || busy !== null} onClick={() => run('preview')}>
            {busy === 'preview' ? 'Đang kiểm…' : 'Xem trước'}
          </button>
          <button
            type="button"
            className={BUTTON_PRIMARY}
            disabled={files.length === 0 || !preview?.canCommit || backfillBlocked || busy !== null}
            onClick={() => run('commit')}
          >
            {busy === 'commit' ? 'Đang ghi…' : 'Ghi dữ liệu'}
          </button>
        </div>
        {files.length > 0 && (
          <ul className="list-disc pl-5 text-xs text-slate-600 dark:text-slate-300" aria-label="File đã chọn">
            {files.map((f) => (
              <li key={f.name}>{f.name}</li>
            ))}
          </ul>
        )}
        {files.length > 0 && !preview && !error && <p className="text-xs text-slate-500 dark:text-slate-400">Bấm "Xem trước" để kiểm bộ file trước khi ghi.</p>}
      </section>

      {error && <ErrorAlert error={error} onRetry={() => run('preview')} disabled={files.length === 0 || busy !== null} />}

      {preview && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <h2 className="font-semibold">
            Kết quả xem trước {preview.snapshotDate ? `— ngày chốt ${formatDate(preview.snapshotDate)}` : ''}
          </h2>

          {preview.setErrors.length > 0 && (
            <div className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300" role="alert">
              <p className="font-semibold">Bộ file chưa hợp lệ, chưa ghi được:</p>
              <ul className="mt-1 list-disc pl-5">
                {preview.setErrors.map((e) => (
                  <li key={e.message}>{e.message}</li>
                ))}
              </ul>
            </div>
          )}

          {preview.backfill && (
            <div className={ALERT_WARN} role="alert">
              <p className="font-semibold">Nạp bù</p>
              <p>
                Ngày chốt của bộ ({formatDate(preview.backfill.snapshotDate)}) cũ hơn ngày chốt mới nhất đã có dữ liệu (
                {formatDate(preview.backfill.latestSnapshotDate)}). Vị thế và Bảng điều khiển vẫn mặc định ngày chốt mới nhất.
              </p>
              <label className="mt-2 flex items-center gap-2">
                <input type="checkbox" checked={confirmBackfill} onChange={(e) => setConfirmBackfill(e.target.checked)} disabled={busy !== null} />
                Tôi xác nhận nạp bù
              </label>
            </div>
          )}

          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  {['Loại', 'File', 'Ngày chốt C', 'Cut-off D', 'Dòng đọc', 'Hợp lệ', 'Bỏ qua', 'Lỗi', 'Cảnh báo', 'Đã nạp trước đó'].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {preview.files.map((f) => (
                  <tr key={f.batchType} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2 font-medium">{BATCH_TYPE_LABEL[f.batchType]}</td>
                    <td className="px-3 py-2">{f.fileName}</td>
                    <td className="px-3 py-2">{formatDate(f.snapshotDate)}</td>
                    <td className="px-3 py-2">{formatDate(f.cutoffDate)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(f.totalRows)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(f.validRows)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(f.skippedRows)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(f.errors.length)}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(f.warnings.length)}</td>
                    <td className="px-3 py-2">
                      {f.alreadyImported ? `${formatDateTime(f.alreadyImported.importedAt)} (#${f.alreadyImported.batchId})` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            "Bỏ qua": dòng TRANSIT của On Hand (hàng đã xuất chưa tới nơi, chỉ dùng kiểm chéo). "Cảnh báo": cặp có trong Master nhưng không có trong Plant Items
            (vẫn nạp, ghi vào cảnh báo chất lượng).
          </p>

          {preview.canCommit && !backfillBlocked && (
            <p className={ALERT_OK}>Bộ file hợp lệ, sẵn sàng ghi. Bấm "Ghi dữ liệu" để nạp.</p>
          )}
          {errors.length > 0 && (
            <>
              <p className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
                {NUMBER.format(errors.length)} lỗi. Cả bộ bị từ chối, chưa ghi gì: sửa file rồi xem trước lại.
              </p>
              <IssueTable issues={errors} />
            </>
          )}
        </section>
      )}

      {result && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <p className={ALERT_OK}>
            Đã nạp bộ 5 file ngày chốt {formatDate(result.snapshotDate)}
            {result.backfill ? ' (nạp bù)' : ''}.
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  {['Loại', 'Lần nạp', 'File', 'Dòng ghi', 'Dòng cũ bị thay'].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.batches.map((b) => (
                  <tr key={b.batchType} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2 font-medium">{BATCH_TYPE_LABEL[b.batchType]}</td>
                    <td className="px-3 py-2">#{b.batchId}</td>
                    <td className="px-3 py-2">{b.fileName}</td>
                    <td className="px-3 py-2 text-right">{NUMBER.format(b.insertedRows)}</td>
                    <td className="px-3 py-2 text-right">
                      {NUMBER.format(b.replacedRows)}
                      {b.batchType === 'TRANSFER' ? ' (cập nhật)' : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <ul className="list-disc pl-5 text-sm text-slate-600 dark:text-slate-300">
            {result.newSuppliers > 0 && <li>{NUMBER.format(result.newSuppliers)} nhà cung cấp mới được tạo từ PO Pending.</li>}
            {result.transferKeptNewerRows > 0 && <li>{NUMBER.format(result.transferKeptNewerRows)} dòng TO giữ nguyên vì đã có bản của ngày chốt mới hơn.</li>}
            <li>
              Kiểm chéo: {NUMBER.format(result.quality.warnings)} cảnh báo
              {Object.entries(result.quality.byRule)
                .filter(([, n]) => n > 0)
                .map(([rule, n]) => ` · ${RULE_LABEL[rule] ?? rule}: ${n}`)
                .join('')}
              {result.quality.skipped.length > 0 && ` (không kiểm được: ${result.quality.skipped.map((r) => RULE_LABEL[r] ?? r).join(', ')})`}.
            </li>
            <li>{NUMBER.format(result.pairWarnings)} cảnh báo cặp ngoài Plant Items.</li>
          </ul>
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
