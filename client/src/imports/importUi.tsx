// Phần dùng chung của các tab màn hình "Nạp dữ liệu": định dạng ngày giờ, số, nhãn loại file, đổi lỗi API sang thông báo.
import { ApiError , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { currentMessages, useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { ALERT_ERROR } from '../ui/styles';
import type { BatchType } from './importsApi';

/** Mã quy tắc kiểm chéo, theo thứ tự hiện trong ô lọc (khớp khóa `imports.rule` ở từ điển). */
export const RULE_CODES = ['MOV_BALANCE', 'CLOSED_EQ_SOH', 'POR_EQ_RECEIVE', 'TRANSIT_EQ_TO', 'BAG_MULTIPLE', 'PAIR_NOT_IN_MASTER'] as const;

/**
 * Định dạng và nhãn dùng chung của các tab: số `1,234.5`, ngày giờ `dd/MM/yyyy HH:mm` theo múi giờ của tài khoản (AC-ALL-04.5),
 * nhãn loại file và quy tắc theo ngôn ngữ hiện hành. Số giữ tối đa 3 chữ số lẻ như bộ định dạng cũ nên số hiển thị không đổi.
 */
export function useImportFormat() {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const timeZone = user?.timeZone ?? '';
  const rules = t.imports.rule as Record<string, string>;
  return {
    num: (n: number) => fmt.dec(n, 3),
    dateTime: (iso: string) => fmt.dateTime(iso, timeZone),
    date: (ymd: string | null | undefined) => fmt.date(ymd ? ymd.slice(0, 10) : null, timeZone),
    batchType: (type: BatchType) => t.imports.batchType[type],
    rule: (code: string) => rules[code] ?? code,
  };
}

export interface ErrorView {
  message: string;
  details: string[];
}

/** Lỗi gọi API → thông báo; chi tiết trùng dòng tiêu đề (vd "Chỉ nhận file .xlsx") bỏ đi. 401 trả null (AuthProvider xử lý). */
export function describeError(err: unknown): ErrorView | null {
  if (err instanceof ApiError && err.status === 401) return null;
  if (err instanceof ApiError) {
    // Lỗi nguồn ngoài (424): câu theo mã chi tiết ổn định, dịch theo ngôn ngữ hiện hành; mã lạ → giữ thông báo của server.
    const upstream = err.status === 424 ? currentMessages().imports.upstream[err.code] : undefined;
    if (upstream) return { message: upstream, details: [] };
    const details = err.details
      .map((d) => (d.field && d.field !== 'file' && d.field !== 'files' ? `${d.field}: ${d.message}` : d.message))
      .filter((d) => d !== err.message);
    return { message: err.message, details };
  }
  return { message: currentMessages().imports.common.networkError, details: [] };
}

/** Hộp lỗi có nút "Thử lại" (nếu có hành động thử lại). */
export function ErrorAlert({ error, onRetry, disabled }: { error: ErrorView; onRetry?: () => void; disabled?: boolean }) {
  const { t, fmt } = useI18n();
  return (
    <div className={ALERT_ERROR} role="alert">
      <p className="font-semibold">{localizeApiMessage(error.message)}</p>
      {error.details.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {error.details.slice(0, 20).map((d, i) => (
            <li key={i}>{d}</li>
          ))}
          {error.details.length > 20 && <li>{t.imports.common.moreErrors(fmt.int(error.details.length - 20))}</li>}
        </ul>
      )}
      {onRetry && (
        <Button className="mt-2" disabled={disabled} onClick={onRetry}>
          {t.imports.common.retry}
        </Button>
      )}
    </div>
  );
}

export const FILE_INPUT_CLASS =
  'max-w-full text-sm file:mr-3 file:rounded file:border file:border-primary file:bg-surface file:px-3 file:py-1.5 max-md:file:py-2.5 file:text-sm file:font-medium file:text-primary hover:file:bg-primary-tint';
