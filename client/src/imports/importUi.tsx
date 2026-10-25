// Phần dùng chung của các tab màn hình "Nạp dữ liệu": định dạng ngày giờ, số, nhãn loại file, đổi lỗi API sang thông báo.
import { ApiError } from '../api/client';
import { ALERT_ERROR, BUTTON } from '../ui/styles';
import type { BatchType } from './importsApi';

export const NUMBER = new Intl.NumberFormat('en-US');

/** Giờ UTC từ server → dd/MM/yyyy HH:mm theo giờ máy (đặc tả mục 9). */
export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** Ngày YYYY-MM-DD → dd/MM/yyyy (không đổi múi giờ). */
export function formatDate(ymd: string | null | undefined): string {
  if (!ymd) return '—';
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

export const BATCH_TYPE_LABEL: Record<BatchType, string> = {
  MASTER: 'Master Data',
  ONHAND: 'On Hand',
  MOVEMENT: 'Inventory Movement',
  PO_PENDING: 'PO Pending',
  POR: 'PO receipt',
  TRANSFER: 'Điều chuyển (TO)',
  FORECAST: 'Forecast',
};

export const RULE_LABEL: Record<string, string> = {
  MOV_BALANCE: 'Cân đối Movement',
  CLOSED_EQ_SOH: 'Closed ≠ SOH RAW',
  POR_EQ_RECEIVE: 'Tổng POR ≠ Receive',
  TRANSIT_EQ_TO: 'TRANSIT ≠ Shipped của TO',
  BAG_MULTIPLE: 'Không phải bội số bao',
  PAIR_NOT_IN_MASTER: 'Cặp ngoài Plant Items',
};

export interface ErrorView {
  message: string;
  details: string[];
}

/** Lỗi gọi API → thông báo; chi tiết trùng dòng tiêu đề (vd "Chỉ nhận file .xlsx") bỏ đi. 401 trả null (AuthProvider xử lý). */
export function describeError(err: unknown): ErrorView | null {
  if (err instanceof ApiError && err.status === 401) return null;
  if (err instanceof ApiError) {
    const details = err.details
      .map((d) => (d.field && d.field !== 'file' && d.field !== 'files' ? `${d.field}: ${d.message}` : d.message))
      .filter((d) => d !== err.message);
    return { message: err.message, details };
  }
  return { message: 'Không gọi được server', details: [] };
}

/** Hộp lỗi có nút "Thử lại" (nếu có hành động thử lại). */
export function ErrorAlert({ error, onRetry, disabled }: { error: ErrorView; onRetry?: () => void; disabled?: boolean }) {
  return (
    <div className={ALERT_ERROR} role="alert">
      <p className="font-semibold">{error.message}</p>
      {error.details.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {error.details.slice(0, 20).map((d, i) => (
            <li key={i}>{d}</li>
          ))}
          {error.details.length > 20 && <li>… và {error.details.length - 20} lỗi khác (bấm "Xem trước" để xem đủ)</li>}
        </ul>
      )}
      {onRetry && (
        <button type="button" className={`${BUTTON} mt-2`} disabled={disabled} onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}

export const FILE_INPUT_CLASS =
  'max-w-full text-sm file:mr-3 file:rounded file:border file:border-slate-300 file:bg-white file:px-3 file:py-1.5 file:text-sm dark:file:border-slate-700 dark:file:bg-slate-900 dark:file:text-slate-100';
