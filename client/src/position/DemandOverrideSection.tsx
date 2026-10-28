// Mục "Nhu cầu tháng" của chi tiết cặp (F04b, US-LOC-03; BR-05a, BR-05b; UF-09): trạng thái của tháng ngày chốt mới nhất và tháng sau,
// lịch sử (mỗi lần sửa hoặc bỏ là một dòng, không sửa dòng cũ), nút Sửa / Bỏ sửa tay / Dùng Forecast mới chỉ hiện khi có quyền
// demand-override.edit và cặp thuộc nhà máy được gán. Luật thật do server kiểm và lỗi 400 / 403 / 409 hiện nguyên văn.
// DOI, mức tính lại ở server: lưu xong gọi onSaved để tải lại chi tiết (giao diện không tính lại, G3).
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { getDemandOverrideHistory, saveDemandOverride, type DemandOverrideHistory, type DemandOverrideItem, type EditableMonth } from './demandOverrideApi';
import { formatDate, formatKg } from './positionUi';

const FORECAST_REASON = 'Dùng Forecast mới';

/** 'YYYY-MM-01' → 'MM/YYYY'. */
export const formatMonth = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function errorText(err: unknown, fallback: string): string | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null; // AuthProvider đưa về trang đăng nhập
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    return details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
  }
  return fallback;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

interface DialogProps {
  factoryId: number;
  materialId: number;
  month: EditableMonth;
  onClose(): void;
  onSaved(message: string): void;
}

/** Sửa nhu cầu tháng: kg ≥ 0, lý do bắt buộc, ngày áp dụng trong khoảng server cho phép. */
function EditDemandDialog({ factoryId, materialId, month, onClose, onSaved }: DialogProps) {
  const [kg, setKg] = useState(month.hasActiveOverride && month.current?.demandKg != null ? String(month.current.demandKg) : '');
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(month.defaultEffectiveDate);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const demandKg = Number(kg);
    if (kg.trim() === '' || !Number.isInteger(demandKg) || demandKg < 0) return setError('Nhu cầu phải là số nguyên kg không âm');
    if (reason.trim() === '') return setError('Lý do là bắt buộc');
    if (!effectiveDate) return setError('Chọn ngày áp dụng');
    setBusy(true);
    try {
      await saveDemandOverride({ factoryId, materialId, periodMonth: month.periodMonth, effectiveDate, demandKg, reason: reason.trim() });
      onSaved(`Đã lưu nhu cầu tháng ${formatMonth(month.periodMonth)}: ${formatKg(demandKg)} kg`);
    } catch (err) {
      setError(errorText(err, 'Không lưu được'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Sửa nhu cầu tháng ${formatMonth(month.periodMonth)}`} onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <Field label="Nhu cầu tháng (kg)">
          <input className={INPUT} type="number" min={0} step={1} inputMode="numeric" value={kg} onChange={(e) => setKg(e.target.value)} required />
        </Field>
        <Field label="Lý do (bắt buộc, tối đa 250 ký tự)">
          <textarea className={INPUT} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </Field>
        <Field label="Ngày áp dụng">
          <input className={INPUT} type="date" min={month.minEffectiveDate} max={month.defaultEffectiveDate} value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
        </Field>
        <p className="text-xs text-slate-600 dark:text-slate-400">
          Mỗi lần lưu là một dòng mới trong lịch sử, dòng cũ giữ nguyên. Số sửa tay thay dự báo của file từ ngày áp dụng; DOI và mức được tính lại.
        </p>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={busy}>
            {busy ? 'Đang lưu…' : 'Lưu'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Bỏ sửa tay hoặc "Dùng Forecast mới": thêm một dòng demandKg = null (BR-05b), cần lý do. */
function ClearDemandDialog({ factoryId, materialId, month, onClose, onSaved, title, defaultReason }: DialogProps & { title: string; defaultReason: string }) {
  const [reason, setReason] = useState(defaultReason);
  const [effectiveDate, setEffectiveDate] = useState(month.defaultEffectiveDate);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (reason.trim() === '') return setError('Lý do là bắt buộc');
    if (!effectiveDate) return setError('Chọn ngày áp dụng');
    setBusy(true);
    try {
      await saveDemandOverride({ factoryId, materialId, periodMonth: month.periodMonth, effectiveDate, demandKg: null, reason: reason.trim() });
      onSaved(`Đã bỏ nhu cầu sửa tay tháng ${formatMonth(month.periodMonth)}: dùng lại dự báo của file`);
    } catch (err) {
      setError(errorText(err, 'Không lưu được'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`${title} — tháng ${formatMonth(month.periodMonth)}`} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          Từ ngày áp dụng, nhu cầu tháng lấy lại <strong>dự báo của file</strong>. Số sửa tay cũ vẫn nằm trong lịch sử.
        </p>
        <Field label="Lý do (bắt buộc)">
          <textarea className={INPUT} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </Field>
        <Field label="Ngày áp dụng">
          <input className={INPUT} type="date" min={month.minEffectiveDate} max={month.defaultEffectiveDate} value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            Hủy
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={busy}>
            {busy ? 'Đang lưu…' : title}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type Action = { kind: 'edit' | 'clear' | 'forecast'; month: EditableMonth };

function stateText(m: EditableMonth): string {
  if (m.current === null) return 'Chưa sửa tay: dùng dự báo của file';
  if (m.current.demandKg === null) return `Đã bỏ sửa tay từ ${formatDate(m.current.effectiveDate)}: dùng dự báo của file`;
  return `Đang sửa tay ${formatKg(m.current.demandKg)} kg từ ${formatDate(m.current.effectiveDate)}`;
}

export function DemandOverrideSection({
  factoryId,
  materialId,
  forecastNewer,
  onSaved,
}: {
  factoryId: number;
  materialId: number;
  /** Cặp đang mang cờ FORECAST_NEWER_THAN_OVERRIDE: nhắc xem lại, gợi ý "Dùng Forecast mới" (BR-05a). */
  forecastNewer: boolean;
  /** Gọi sau khi lưu để trang chi tiết tải lại số liệu đã tính. */
  onSaved(): void;
}) {
  const { user } = useAuth();
  const inScope = user !== null && (user.factoryScope === 'ALL' || user.factoryIds.includes(factoryId));
  const canEdit = can(user, 'demand-override.edit') && inScope;
  const [history, setHistory] = useState<DemandOverrideHistory | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    getDemandOverrideHistory(factoryId, materialId, controller.signal)
      .then(setHistory)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setHistory(null);
        setError(errorText(err, 'Không tải được lịch sử nhu cầu'));
      });
    return () => controller.abort();
  }, [factoryId, materialId, reloadKey]);

  const saved = useCallback(
    (message: string) => {
      setAction(null);
      setNotice(message);
      setReloadKey((k) => k + 1);
      onSaved();
    },
    [onSaved],
  );

  const items = history?.items ?? [];
  return (
    <section className={`${CARD} flex flex-col gap-3 p-4`} aria-label="Nhu cầu tháng">
      <h2 className="font-semibold">Nhu cầu tháng</h2>
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className={ALERT_ERROR}>
          {error}
        </p>
      )}
      {forecastNewer && (
        <p className="text-sm text-amber-800 dark:text-amber-300">Forecast mới hơn số sửa tay: xem lại, hoặc bấm “Dùng Forecast mới” để dùng lại dự báo của file.</p>
      )}

      {history && history.editableMonths.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">Chưa nạp ngày chốt nào nên chưa sửa được nhu cầu.</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        {history?.editableMonths.map((m) => (
          <div key={m.periodMonth} className="flex flex-col gap-2 rounded border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-medium">Tháng {formatMonth(m.periodMonth)}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{stateText(m)}</p>
            {m.current && m.current.demandKg !== null && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {m.current.createdByName}: {m.current.reason}
              </p>
            )}
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={BUTTON_PRIMARY} onClick={() => setAction({ kind: 'edit', month: m })}>
                  Sửa
                </button>
                {m.hasActiveOverride && (
                  <button type="button" className={BUTTON} onClick={() => setAction({ kind: 'clear', month: m })}>
                    Bỏ sửa tay
                  </button>
                )}
                {m.hasActiveOverride && forecastNewer && (
                  <button type="button" className={BUTTON} onClick={() => setAction({ kind: 'forecast', month: m })}>
                    Dùng Forecast mới
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">Lịch sử sửa tay ({items.length} dòng, mới nhất trước)</h3>
        {items.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">Chưa có lần sửa tay nào.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-medium">Tháng</th>
                  <th className="px-3 py-2 font-medium">Áp dụng từ</th>
                  <th className="px-3 py-2 text-right font-medium">Nhu cầu (kg)</th>
                  <th className="px-3 py-2 font-medium">Lý do</th>
                  <th className="px-3 py-2 font-medium">Người sửa</th>
                  <th className="px-3 py-2 font-medium">Lúc</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i: DemandOverrideItem) => (
                  <tr key={i.overrideId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2">
                      {formatMonth(i.periodMonth)}
                      {i.isLatestOfMonth && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs text-sky-800 dark:bg-sky-900/30 dark:text-sky-300">Mới nhất</span>}
                    </td>
                    <td className="px-3 py-2">{formatDate(i.effectiveDate)}</td>
                    <td className="px-3 py-2 text-right">{i.demandKg === null ? 'Bỏ sửa tay' : formatKg(i.demandKg)}</td>
                    <td className="px-3 py-2">{i.reason}</td>
                    <td className="px-3 py-2">{i.createdByName}</td>
                    <td className="px-3 py-2">{new Date(i.createdAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {action?.kind === 'edit' && <EditDemandDialog factoryId={factoryId} materialId={materialId} month={action.month} onClose={() => setAction(null)} onSaved={saved} />}
      {action?.kind === 'clear' && (
        <ClearDemandDialog factoryId={factoryId} materialId={materialId} month={action.month} onClose={() => setAction(null)} onSaved={saved} title="Bỏ sửa tay" defaultReason="" />
      )}
      {action?.kind === 'forecast' && (
        <ClearDemandDialog
          factoryId={factoryId}
          materialId={materialId}
          month={action.month}
          onClose={() => setAction(null)}
          onSaved={saved}
          title="Dùng Forecast mới"
          defaultReason={FORECAST_REASON}
        />
      )}
    </section>
  );
}
