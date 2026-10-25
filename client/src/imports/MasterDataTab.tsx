// Tab "Master Data" (F03a, plan TASK-B04): chọn file → Xem trước (không ghi) → Ghi (gửi lại file, server kiểm lại).
// Nút Ghi chỉ bật khi bản xem trước của ĐÚNG file đang chọn không có lỗi. Màn hình không tính gì: chỉ hiện số server trả.
import { useRef, useState, type ChangeEvent } from 'react';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD } from '../ui/styles';
import { describeError, ErrorAlert, FILE_INPUT_CLASS, formatDate, formatDateTime, NUMBER, type ErrorView } from './importUi';
import { importMasterData, previewMasterData, type ImportMasterDataResult, type MasterDataPreview } from './importsApi';
import { IssueTable } from './IssueTable';

const ENTITY_LABEL: Record<keyof ImportMasterDataResult['counts'], string> = {
  factories: 'Nhà máy',
  materials: 'Nguyên liệu',
  suppliers: 'Nhà cung cấp',
  factoryMaterials: 'Cặp nhà máy – NL',
};

type Busy = 'preview' | 'commit' | null;

export function MasterDataTab() {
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
          File <strong>Master Data.xlsx</strong> xuất từ ERP, gồm các sheet Plants, Items, Plant Items, Vendors (sheet Vendor Items được bỏ qua).
          Nạp lại sẽ cập nhật theo mã; mã không còn trong file được đánh dấu ngưng dùng, không bị xóa. PIC, số lẻ, lead time, bật/tắt theo dõi giữ
          nguyên.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            onChange={onPick}
            disabled={busy !== null}
            className={FILE_INPUT_CLASS}
            aria-label="Chọn file Master Data"
          />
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
            <div><dt className="text-slate-500 dark:text-slate-400">Nhà máy</dt><dd className="font-semibold">{NUMBER.format(preview.sheetRows.plants)}</dd></div>
            <div><dt className="text-slate-500 dark:text-slate-400">Nguyên liệu</dt><dd className="font-semibold">{NUMBER.format(preview.sheetRows.items)}</dd></div>
            <div><dt className="text-slate-500 dark:text-slate-400">Cặp nhà máy – NL</dt><dd className="font-semibold">{NUMBER.format(preview.sheetRows.plantItems)}</dd></div>
            <div><dt className="text-slate-500 dark:text-slate-400">Nhà cung cấp</dt><dd className="font-semibold">{NUMBER.format(preview.sheetRows.vendors)}</dd></div>
          </dl>
          {preview.alreadyImported && (
            <p className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
              File có cùng nội dung đã nạp lúc {formatDateTime(preview.alreadyImported.importedAt)} (lần nạp #{preview.alreadyImported.batchId}). Vẫn ghi lại
              được.
            </p>
          )}
          {preview.canCommit ? (
            <p className={ALERT_OK}>Không có lỗi: {NUMBER.format(preview.totalRows)} dòng sẵn sàng ghi. Bấm "Ghi" để nạp.</p>
          ) : (
            <>
              <p className={ALERT_ERROR}>
                {NUMBER.format(preview.errors.length)} lỗi ở {NUMBER.format(preview.errorRows)} dòng. File bị từ chối cả file, chưa ghi gì: sửa file rồi
                xem trước lại.
              </p>
              <IssueTable issues={preview.errors} />
            </>
          )}
        </section>
      )}

      {result && (
        <section className={`${CARD} flex flex-col gap-3 p-4`}>
          <p className={ALERT_OK}>
            Đã nạp Master Data (lần nạp #{result.batchId}, ngày {formatDate(result.importDate)}, {NUMBER.format(result.totalRows)} dòng).
          </p>
          <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  {['Bảng', 'Trong file', 'Thêm', 'Cập nhật', 'Không đổi', 'Bật lại', 'Ngưng dùng'].map((h) => (
                    <th key={h} scope="col" className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {(Object.keys(ENTITY_LABEL) as (keyof typeof ENTITY_LABEL)[]).map((k) => {
                  const c = result.counts[k];
                  return (
                    <tr key={k} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-2">{ENTITY_LABEL[k]}</td>
                      {[c.inFile, c.inserted, c.updated, c.unchanged, c.reactivated, c.deactivated].map((n, i) => (
                        <td key={i} className="px-3 py-2 text-right">
                          {NUMBER.format(n)}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">"Cập nhật" gồm cả dòng chỉ được bật lại. Xem danh mục đã nạp ở màn hình Danh mục.</p>
        </section>
      )}
    </div>
  );
}
