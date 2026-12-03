// Mục "Nhu cầu tháng" của chi tiết cặp (F04b, US-LOC-03; BR-05a, BR-05b; UF-09): MỘT khối gồm số đang dùng để tính kèm nhãn "Sửa tay" hoặc
// "Dự báo file", người sửa, ngày áp dụng và lý do khi đang sửa tay, và một nút "Sửa" (hộp thoại có ô chọn tháng). Nút "Bỏ sửa tay" chỉ hiện khi
// tháng đang có sửa tay, "Dùng Forecast mới" chỉ khi có cờ FORECAST_NEWER_THAN_OVERRIDE (AC-LOC-03.6). Lịch sử đóng mặc định, mỗi lần sửa là
// mục hai dòng, không cuộn ngang ở khung trượt và ở 375 px (AC-LOC-03.7). Mỗi lần sửa hoặc bỏ là một dòng riêng, không sửa dòng cũ.
// Nút chỉ hiện khi có quyền demand-override.edit và cặp thuộc nhà máy được gán; luật thật do server kiểm và lỗi 400 / 403 / 409 hiện nguyên văn.
// DOI, mức tính lại ở server: lưu xong gọi onSaved để tải lại chi tiết (giao diện không tính lại, G3).
// Chữ qua t, số và ngày giờ qua fmt (US-ALL-04). Thông báo và lỗi do client sinh được giữ dạng hàm `(t) => chữ` trong state, dịch lúc vẽ,
// nên đổi ngôn ngữ khi hộp thoại đang mở hay thông báo đang hiện vẫn đúng; lỗi do server trả giữ nguyên (AC-ALL-04.4).
import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import type { Messages } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input, Select, Textarea } from '../ui/Field';
import { ALERT_ERROR, ALERT_OK, ALERT_WARN } from '../ui/styles';
import { getDemandOverrideHistory, saveDemandOverride, type DemandOverrideHistory, type DemandOverrideItem, type EditableMonth } from './demandOverrideApi';
import { defaultEditableMonth, demandActions } from './detailLogic';
import { FoldBlock, type FoldBlockProps } from './FoldBlock';
import type { DemandOverrideInEffect } from './positionApi';
import { useDisplay } from './positionUi';
import { DateInput } from '../ui/DateInput';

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

interface DialogProps {
  factoryId: number;
  materialId: number;
  month: EditableMonth;
  onClose(): void;
  onSaved(message: Held): void;
}

const kgOf = (m: EditableMonth) => (m.hasActiveOverride && m.current?.demandKg != null ? String(m.current.demandKg) : '');

/** Sửa nhu cầu tháng: chọn tháng (các tháng server cho sửa), kg ≥ 0, lý do bắt buộc, ngày áp dụng trong khoảng server cho phép. */
function EditDemandDialog({ factoryId, materialId, months, month: initial, onClose, onSaved }: Omit<DialogProps, 'month'> & { months: EditableMonth[]; month: EditableMonth }) {
  const { t, kg: kgText } = useDisplay();
  const dd = t.position.demand;
  const [month, setMonth] = useState(initial);
  const [kg, setKg] = useState(kgOf(initial));
  const [reason, setReason] = useState('');
  const [effectiveDate, setEffectiveDate] = useState(initial.defaultEffectiveDate);
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);

  // Đổi tháng thì số kg và ngày áp dụng theo tháng đó (khoảng ngày do server trả theo từng tháng).
  function pickMonth(periodMonth: string) {
    const next = months.find((m) => m.periodMonth === periodMonth);
    if (!next) return;
    setMonth(next);
    setKg(kgOf(next));
    setEffectiveDate(next.defaultEffectiveDate);
  }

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
        <Field label={dd.editDialog.month}>
          {(c) => (
            <Select {...c} value={month.periodMonth} onChange={(e) => pickMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m.periodMonth} value={m.periodMonth}>
                  {formatMonth(m.periodMonth)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={dd.editDialog.kg}>
          {(c) => <Input {...c} type="number" min={0} step={1} inputMode="numeric" value={kg} onChange={(e) => setKg(e.target.value)} required />}
        </Field>
        <Field label={dd.editDialog.reason}>
          {(c) => <Textarea {...c} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} required />}
        </Field>
        <Field label={dd.editDialog.effective}>
          {(c) => <DateInput {...c} min={month.minEffectiveDate} max={month.defaultEffectiveDate} value={effectiveDate} onChange={(value) => setEffectiveDate(value)} required />}
        </Field>
        <p className="text-xs text-fg-muted">{dd.editDialog.help}</p>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? dd.saving : t.common.save}
          </Button>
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
          {(c) => <Textarea {...c} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} required />}
        </Field>
        <Field label={dd.editDialog.effective}>
          {(c) => <DateInput {...c} min={month.minEffectiveDate} max={month.defaultEffectiveDate} value={effectiveDate} onChange={(value) => setEffectiveDate(value)} required />}
        </Field>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? dd.saving : action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

type Action = { kind: 'edit' | 'clear' | 'forecast'; month: EditableMonth };

export function DemandOverrideSection({
  factoryId,
  materialId,
  snapshotDate,
  usedKg,
  override,
  forecastNewer,
  onSaved,
  compact = false,
  open,
  onToggle,
}: Pick<FoldBlockProps, 'open' | 'onToggle' | 'compact'> & {
  factoryId: number;
  materialId: number;
  /** Ngày chốt đang xem: tháng của nó là tháng mặc định của hộp Sửa (AC-LOC-03.6). */
  snapshotDate: string;
  /** Nhu cầu tháng đang dùng để tính (kg), do server trả; null khi không có dự báo. */
  usedKg: number | null;
  /** Số sửa tay đang áp dụng (người sửa, ngày áp dụng, lý do); null = đang dùng dự báo của file. */
  override: DemandOverrideInEffect | null;
  /** Cặp đang mang cờ FORECAST_NEWER_THAN_OVERRIDE: nhắc xem lại, gợi ý "Dùng Forecast mới" (BR-05a). */
  forecastNewer: boolean;
  /** Gọi sau khi lưu để trang chi tiết tải lại số liệu đã tính. */
  onSaved(): void;
}) {
  const { user } = useAuth();
  const { t, kg, date, dateTime } = useDisplay();
  const dd = t.position.demand;
  const historyId = useId();
  const inScope = user !== null && (user.factoryScope === 'ALL' || user.factoryIds.includes(factoryId));
  const canEdit = can(user, 'demand-override.edit') && inScope;
  const [history, setHistory] = useState<DemandOverrideHistory | null>(null);
  const [error, setError] = useState<Held | null>(null);
  const [notice, setNotice] = useState<Held | null>(null);
  const [action, setAction] = useState<Action | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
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

  const months = history?.editableMonths ?? [];
  const month = defaultEditableMonth(months, snapshotDate);
  const actions = demandActions(month, forecastNewer);
  const items = history?.items ?? [];
  const hasActions = canEdit && (actions.edit || actions.clear || actions.useForecast);
  // Nút "Lịch sử (n)": dưới 640 px nằm cùng hàng với các nút Sửa (AC-POS-01.33), từ 640 px nằm riêng dưới khối như cũ; chỉ một bản hiện.
  const historyButton = (className: string) => (
    <Button variant="ghost" size="sm" className={className} aria-expanded={historyOpen} aria-controls={historyId} onClick={() => setHistoryOpen((o) => !o)}>
      <span aria-hidden="true">{historyOpen ? '▾' : '▸'}</span>
      {dd.historyToggle(items.length)}
    </Button>
  );
  return (
    <FoldBlock
      title={dd.title}
      // Đóng khối vẫn đọc được số đang dùng và nguồn của nó (số server trả).
      summary={`${usedKg === null ? dd.noForecast : `${kg(usedKg)} kg`} · ${override ? dd.sourceManual : dd.sourceForecast}`}
      compact={compact}
      open={open}
      onToggle={onToggle}
    >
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
      {forecastNewer && <p className={ALERT_WARN}>{dd.forecastNewer}</p>}

      {history && months.length === 0 && <p className="text-sm text-fg-muted">{dd.noSnapshot}</p>}

      <div className="flex flex-col gap-1 rounded-card border border-line bg-primary-soft p-3">
        <p className="flex flex-wrap items-center gap-2">
          <span className="text-lg font-bold leading-tight">{usedKg === null ? dd.noForecast : `${kg(usedKg)} kg`}</span>
          <span className="rounded-chip border border-primary/40 bg-surface px-1.5 py-0.5 text-xs font-semibold text-primary">{override ? dd.sourceManual : dd.sourceForecast}</span>
        </p>
        {override && <p className="text-xs text-fg-muted">{dd.manualLine(override.createdBy, date(override.effectiveDate), override.reason)}</p>}
        <div className={`flex flex-wrap items-center gap-2 sm:mt-1 ${hasActions ? 'mt-1' : 'sm:hidden'}`}>
            {canEdit && actions.edit && month && (
              <Button variant="primary" onClick={() => setAction({ kind: 'edit', month })}>
                {dd.edit}
              </Button>
            )}
            {canEdit && actions.clear && month && <Button onClick={() => setAction({ kind: 'clear', month })}>{dd.clear}</Button>}
            {canEdit && actions.useForecast && month && <Button onClick={() => setAction({ kind: 'forecast', month })}>{dd.useForecast}</Button>}
            {historyButton('sm:hidden')}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {historyButton('self-start max-sm:hidden')}
        <div id={historyId} hidden={!historyOpen}>
          {items.length === 0 ? (
            <p className="text-sm text-fg-muted">{dd.historyEmpty}</p>
          ) : (
            <>
              <p className="mb-1 text-xs text-fg-muted">{dd.historyHint}</p>
              <ol className="flex flex-col">
                {items.map((i: DemandOverrideItem) => (
                  <li key={i.overrideId} className="flex flex-col gap-0.5 border-t border-line py-2 text-sm first:border-t-0 even:bg-primary-soft">
                    <p className="flex flex-wrap items-center gap-x-2 font-medium [overflow-wrap:anywhere]">
                      <span>{dd.historyTop(formatMonth(i.periodMonth), i.demandKg === null ? dd.clearedCell : `${kg(i.demandKg)} kg`, date(i.effectiveDate))}</span>
                      {i.isLatestOfMonth && <span className="rounded-chip border border-primary/40 bg-surface px-1.5 py-0.5 text-xs text-primary">{dd.latest}</span>}
                    </p>
                    <p className="text-xs text-fg-muted [overflow-wrap:anywhere]">{dd.historyBottom(i.createdByName, dateTime(i.createdAt), i.reason)}</p>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>

      {action?.kind === 'edit' && (
        <EditDemandDialog factoryId={factoryId} materialId={materialId} months={months} month={action.month} onClose={() => setAction(null)} onSaved={saved} />
      )}
      {(action?.kind === 'clear' || action?.kind === 'forecast') && (
        <ClearDemandDialog factoryId={factoryId} materialId={materialId} month={action.month} onClose={() => setAction(null)} onSaved={saved} kind={action.kind} />
      )}
    </FoldBlock>
  );
}
