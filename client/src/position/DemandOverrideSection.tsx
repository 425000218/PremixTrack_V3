// Mục "Nhu cầu tháng" của chi tiết cặp (F04b, US-LOC-03; BR-05a, BR-05b; UF-09): trạng thái của tháng ngày chốt mới nhất và tháng sau,
// lịch sử (mỗi lần sửa hoặc bỏ là một dòng, không sửa dòng cũ), nút Sửa / Bỏ sửa tay / Dùng Forecast mới chỉ hiện khi có quyền
// demand-override.edit và cặp thuộc nhà máy được gán. Luật thật do server kiểm và lỗi 400 / 403 / 409 hiện nguyên văn.
// DOI, mức tính lại ở server: lưu xong gọi onSaved để tải lại chi tiết (giao diện không tính lại, G3).
// Chữ qua t, số và ngày giờ qua fmt (US-ALL-04). Thông báo và lỗi do client sinh được giữ dạng hàm `(t) => chữ` trong state, dịch lúc vẽ,
// nên đổi ngôn ngữ khi hộp thoại đang mở hay thông báo đang hiện vẫn đúng; lỗi do server trả giữ nguyên (AC-ALL-04.4).
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import type { Messages } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { getDemandOverrideHistory, saveDemandOverride, type DemandOverrideHistory, type DemandOverrideItem, type EditableMonth } from './demandOverrideApi';
import { useDisplay } from './positionUi';

/** Chữ chọn theo ngôn ngữ lúc vẽ. Bọc trong object khi cất vào state để React không tưởng là hàm cập nhật. */
type Msg = (t: Messages) => string;
interface Held {
  msg: Msg;
}

/** 'YYYY-MM-01' → 'MM/YYYY'. */
export const formatMonth = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function errorOf(err: unknown, fallback: Msg): Held | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null; // AuthProvider đưa về trang đăng nhập
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    const text = details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
    return { msg: () => localizeApiMessage(text) };
  }
  return { msg: fallback };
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
  onSaved(message: Held): void;
}

/** Sửa nhu cầu tháng: kg ≥ 0, lý do bắt buộc, ngày áp dụng trong khoảng server cho phép. */
function EditDemandDialog({ factoryId, materialId, month, onClose, onSaved }: DialogProps) {
  const { t, kg: kgText } = useDisplay();
  const dd = t.position.demand;
  const [kg, setKg] = useState(month.hasActiveOverride && month.current?.demandKg != null ? String(month.current.demandKg) : '');
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(month.defaultEffectiveDate);
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const demandKg = Number(kg);
    if (kg.trim() === '' || !Number.isInteger(demandKg) || demandKg < 0) return setError({ msg: (m) => m.position.demand.editDialog.invalidKg });
    if (reason.trim() === '') return setError({ msg: (m) => m.position.demand.editDialog.reasonRequired });
    if (!effectiveDate) return setError({ msg: (m) => m.position.demand.editDialog.dateRequired });
    setBusy(true);
    try {
      await saveDemandOverride({ factoryId, materialId, periodMonth: month.periodMonth, effectiveDate, demandKg, reason: reason.trim() });
      onSaved({ msg: (m) => m.position.demand.editDialog.saved(formatMonth(month.periodMonth), kgText(demandKg)) });
    } catch (err) {
      setError(errorOf(err, (m) => m.position.demand.saveError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={dd.editDialog.title(formatMonth(month.periodMonth))} onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <Field label={dd.editDialog.kg}>
          <input className={INPUT} type="number" min={0} step={1} inputMode="numeric" value={kg} onChange={(e) => setKg(e.target.value)} required />
        </Field>
        <Field label={dd.editDialog.reason}>
          <textarea className={INPUT} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </Field>
        <Field label={dd.editDialog.effective}>
          <input className={INPUT} type="date" min={month.minEffectiveDate} max={month.defaultEffectiveDate} value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
        </Field>
        <p className="text-xs text-slate-600 dark:text-slate-400">{dd.editDialog.help}</p>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={busy}>
            {busy ? dd.saving : t.common.save}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** Bỏ sửa tay hoặc "Dùng Forecast mới": thêm một dòng demandKg = null (BR-05b), cần lý do. */
function ClearDemandDialog({ factoryId, materialId, month, onClose, onSaved, kind }: DialogProps & { kind: 'clear' | 'forecast' }) {
  const { t } = useDisplay();
  const dd = t.position.demand;
  const action = kind === 'clear' ? dd.clear : dd.useForecast;
  const [reason, setReason] = useState(kind === 'forecast' ? dd.forecastReason : '');
  const [effectiveDate, setEffectiveDate] = useState(month.defaultEffectiveDate);
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (reason.trim() === '') return setError({ msg: (m) => m.position.demand.editDialog.reasonRequired });
    if (!effectiveDate) return setError({ msg: (m) => m.position.demand.editDialog.dateRequired });
    setBusy(true);
    try {
      await saveDemandOverride({ factoryId, materialId, periodMonth: month.periodMonth, effectiveDate, demandKg: null, reason: reason.trim() });
      onSaved({ msg: (m) => m.position.demand.clearDialog.saved(formatMonth(month.periodMonth)) });
    } catch (err) {
      setError(errorOf(err, (m) => m.position.demand.saveError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={dd.clearDialog.title(action, formatMonth(month.periodMonth))} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          {dd.clearDialog.beforeStrong}
          <strong>{dd.clearDialog.strong}</strong>
          {dd.clearDialog.afterStrong}
        </p>
        <Field label={dd.clearDialog.reason}>
          <textarea className={INPUT} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} required />
        </Field>
        <Field label={dd.editDialog.effective}>
          <input className={INPUT} type="date" min={month.minEffectiveDate} max={month.defaultEffectiveDate} value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} required />
        </Field>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            {t.common.cancel}
          </button>
          <button type="submit" className={BUTTON_PRIMARY} disabled={busy}>
            {busy ? dd.saving : action}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

type Action = { kind: 'edit' | 'clear' | 'forecast'; month: EditableMonth };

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
  const { t, kg, date, dateTime } = useDisplay();
  const dd = t.position.demand;
  const inScope = user !== null && (user.factoryScope === 'ALL' || user.factoryIds.includes(factoryId));
  const canEdit = can(user, 'demand-override.edit') && inScope;
  const [history, setHistory] = useState<DemandOverrideHistory | null>(null);
  const [error, setError] = useState<Held | null>(null);
  const [notice, setNotice] = useState<Held | null>(null);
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
        setError(errorOf(err, (m) => m.position.demand.historyLoadError));
      });
    return () => controller.abort();
  }, [factoryId, materialId, reloadKey]);

  const saved = useCallback(
    (message: Held) => {
      setAction(null);
      setNotice(message);
      setReloadKey((k) => k + 1);
      onSaved();
    },
    [onSaved],
  );

  const stateText = (m: EditableMonth): string => {
    if (m.current === null) return dd.stateNone;
    if (m.current.demandKg === null) return dd.stateCleared(date(m.current.effectiveDate));
    return dd.stateActive(kg(m.current.demandKg), date(m.current.effectiveDate));
  };

  const items = history?.items ?? [];
  return (
    <section className={`${CARD} flex flex-col gap-3 p-4`} aria-label={dd.title}>
      <h2 className="font-semibold">{dd.title}</h2>
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice.msg(t)}
        </p>
      )}
      {error && (
        <p role="alert" className={ALERT_ERROR}>
          {error.msg(t)}
        </p>
      )}
      {forecastNewer && <p className="text-sm text-amber-800 dark:text-amber-300">{dd.forecastNewer}</p>}

      {history && history.editableMonths.length === 0 && <p className="text-sm text-slate-500 dark:text-slate-400">{dd.noSnapshot}</p>}

      <div className="grid gap-3 sm:grid-cols-2">
        {history?.editableMonths.map((m) => (
          <div key={m.periodMonth} className="flex flex-col gap-2 rounded border border-slate-200 p-3 dark:border-slate-800">
            <p className="font-medium">{dd.month(formatMonth(m.periodMonth))}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{stateText(m)}</p>
            {m.current && m.current.demandKg !== null && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {m.current.createdByName}: {m.current.reason}
              </p>
            )}
            {canEdit && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={BUTTON_PRIMARY} onClick={() => setAction({ kind: 'edit', month: m })}>
                  {dd.edit}
                </button>
                {m.hasActiveOverride && (
                  <button type="button" className={BUTTON} onClick={() => setAction({ kind: 'clear', month: m })}>
                    {dd.clear}
                  </button>
                )}
                {m.hasActiveOverride && forecastNewer && (
                  <button type="button" className={BUTTON} onClick={() => setAction({ kind: 'forecast', month: m })}>
                    {dd.useForecast}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <h3 className="text-sm font-medium">{dd.history(items.length)}</h3>
        {items.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{dd.historyEmpty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-max text-left text-sm">
              <thead className="bg-slate-50 text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-medium">{dd.col.month}</th>
                  <th className="px-3 py-2 font-medium">{dd.col.from}</th>
                  <th className="px-3 py-2 text-right font-medium">{dd.col.kg}</th>
                  <th className="px-3 py-2 font-medium">{dd.col.reason}</th>
                  <th className="px-3 py-2 font-medium">{dd.col.by}</th>
                  <th className="px-3 py-2 font-medium">{dd.col.at}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((i: DemandOverrideItem) => (
                  <tr key={i.overrideId} className="border-t border-slate-100 dark:border-slate-800">
                    <td className="px-3 py-2">
                      {formatMonth(i.periodMonth)}
                      {i.isLatestOfMonth && <span className="ml-2 rounded bg-sky-50 px-1.5 py-0.5 text-xs text-sky-800 dark:bg-sky-900/30 dark:text-sky-300">{dd.latest}</span>}
                    </td>
                    <td className="px-3 py-2">{date(i.effectiveDate)}</td>
                    <td className="px-3 py-2 text-right">{i.demandKg === null ? dd.clearedCell : kg(i.demandKg)}</td>
                    <td className="px-3 py-2">{i.reason}</td>
                    <td className="px-3 py-2">{i.createdByName}</td>
                    <td className="px-3 py-2">{dateTime(i.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {action?.kind === 'edit' && <EditDemandDialog factoryId={factoryId} materialId={materialId} month={action.month} onClose={() => setAction(null)} onSaved={saved} />}
      {(action?.kind === 'clear' || action?.kind === 'forecast') && (
        <ClearDemandDialog factoryId={factoryId} materialId={materialId} month={action.month} onClose={() => setAction(null)} onSaved={saved} kind={action.kind} />
      )}
    </section>
  );
}
