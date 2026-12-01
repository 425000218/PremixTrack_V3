// UI-8 (AC-SUP-04.41, .42): bảng 5 loại file của bộ ngày chốt, mỗi dòng một loại: tên loại, mẫu tên file, lần nạp gần nhất và kết quả.
// "Lần nạp gần nhất" lấy từ API lịch sử nạp sẵn có (GET /imports, lọc theo loại, mới nhất trước), mỗi loại một lời gọi; không thêm API.
// Màn hình không tính gì: chỉ hiện số server trả (G3). Lỗi gọi (thiếu quyền xem lịch sử, mất mạng) thì ô hiện "—", không chặn việc nạp.
import { useEffect, useState } from 'react';
import { useI18n } from '../i18n';
import { DEFAULT_TABLE_QUERY, toQueryString } from '../ui/DataTable';
import { Skeleton } from '../ui/Skeleton';
import { useImportFormat } from './importUi';
import { listImportBatches, type DatedBatchType, type ImportBatch } from './importsApi';

export const DAILY_TYPES: readonly DatedBatchType[] = ['ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER'];

/** Mẫu tên file ERP: tên riêng của file nguồn, giống nhau ở hai ngôn ngữ (như ghi chú đầu `i18n/messages/imports.ts`). */
const FILE_PATTERN: Record<DatedBatchType, string> = {
  ONHAND: 'On Hand (Cut off 06h DDMMYY)',
  MOVEMENT: 'Inventory Movement Report DDMMYY',
  PO_PENDING: 'PO Pending (Cut off 06h DDMMYY)',
  POR: 'PO receipt DDMMYY-DDMMYY',
  TRANSFER: 'TransferOrderInquiry…',
};

/** Truy vấn "lần nạp mới nhất của một loại": trang 1, 10 dòng (cỡ trang nhỏ nhất server nhận), sắp theo lúc nạp giảm dần; chỉ lấy dòng đầu. */
export function latestBatchQuery(batchType: DatedBatchType): string {
  return toQueryString({ ...DEFAULT_TABLE_QUERY, pageSize: '10', sort: 'importedAt', order: 'desc' }, { batchType });
}

type Latest = Partial<Record<DatedBatchType, ImportBatch | null | 'error'>>;

/** `reloadKey` đổi (vd. sau khi ghi xong) thì tải lại. */
export function DailyFileTable({ reloadKey }: { reloadKey: number }) {
  const { t } = useI18n();
  const { num, date, dateTime, batchType } = useImportFormat();
  const f = t.imports.daily.files;
  const [latest, setLatest] = useState<Latest | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all(
      DAILY_TYPES.map((bt) =>
        listImportBatches(latestBatchQuery(bt), ctrl.signal).then(
          (res) => [bt, res.data[0] ?? null] as const,
          () => [bt, 'error' as const] as const,
        ),
      ),
    ).then((pairs) => {
      if (!ctrl.signal.aborted) setLatest(Object.fromEntries(pairs) as Latest);
    });
    return () => ctrl.abort();
  }, [reloadKey]);

  const loading = latest === null;

  /** Ô "Lần nạp gần nhất": ngày chốt + lúc nạp, số lần nạp. */
  const lastCell = (b: Latest[DatedBatchType]) =>
    loading ? (
      <Skeleton className="h-4 w-36" />
    ) : b === 'error' || b === undefined ? (
      '—'
    ) : b === null ? (
      <span className="text-fg-muted">{f.never}</span>
    ) : (
      <span className="flex flex-col">
        <span className="tabular-nums">{f.snapshot(date(b.snapshotDate))}</span>
        <span className="text-xs text-fg-muted tabular-nums">{f.importedAt(dateTime(b.importedAt), String(b.batchId))}</span>
      </span>
    );
  /** Ô "Kết quả": dòng hợp lệ / dòng đọc; chip vàng nhạt khi server báo dòng lỗi. */
  const resultCell = (b: Latest[DatedBatchType]) =>
    loading ? (
      <Skeleton className="h-4 w-28" />
    ) : b && b !== 'error' ? (
      <span className="flex flex-wrap items-center gap-2 tabular-nums">
        <span>{f.rows(num(b.validRows), num(b.totalRows))}</span>
        {b.errorRows > 0 && <span className="rounded-chip bg-warning-soft px-1.5 py-0.5 text-xs font-semibold text-warning-soft-fg">{f.errorRows(num(b.errorRows))}</span>}
      </span>
    ) : (
      '—'
    );

  return (
    <div className="min-w-0 rounded-card border border-line" aria-busy={loading || undefined} data-testid="daily-file-table">
      {loading && <span className="sr-only">{f.loading}</span>}
      {/* Từ 640 px: bảng 4 cột. Dưới 640 px: danh sách, mỗi loại một khối (không cuộn ngang, AC-SUP-04.42). */}
      <div className="overflow-x-auto max-sm:hidden">
        <table className="w-full min-w-max text-left text-sm" aria-label={f.label}>
          <thead className="bg-surface-muted text-fg-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">{f.col.type}</th>
              <th scope="col" className="px-3 py-2 font-medium">{f.col.pattern}</th>
              <th scope="col" className="px-3 py-2 font-medium">{f.col.last}</th>
              <th scope="col" className="px-3 py-2 font-medium">{f.col.result}</th>
            </tr>
          </thead>
          <tbody>
            {DAILY_TYPES.map((bt) => (
              <tr key={bt} className="border-t border-line">
                <th scope="row" className="px-3 py-2 font-semibold text-fg">{batchType(bt)}</th>
                <td className="px-3 py-2 text-xs text-fg-muted italic">{FILE_PATTERN[bt]}</td>
                <td className="px-3 py-2">{lastCell(latest?.[bt])}</td>
                <td className="px-3 py-2">{resultCell(latest?.[bt])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ul className="divide-y divide-line sm:hidden" aria-label={f.label}>
        {DAILY_TYPES.map((bt) => (
          <li key={bt} className="flex flex-col gap-1 px-3 py-2 text-sm">
            <span className="font-semibold text-fg">{batchType(bt)}</span>
            <span className="text-xs break-words text-fg-muted italic">{FILE_PATTERN[bt]}</span>
            {lastCell(latest?.[bt])}
            {resultCell(latest?.[bt])}
          </li>
        ))}
      </ul>
    </div>
  );
}
