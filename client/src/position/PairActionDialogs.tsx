// Hai hộp thoại mở ngay trong chi tiết cặp (chủ dự án duyệt 02/12/2026), không rời màn Vị thế:
// - "Thêm lịch giao" (AC-POS-01.88 → .91): PO (khóa khi bấm trên dòng PO), NCC, ngày giao, số kg, ghi chú; nút "Dùng số đề xuất". Lưu = tải tuần của cặp
//   (GET /delivery-plans cùng factoryId, materialId) → ghép ô (scheduleDraft.mergeIntoWeek) → PUT /delivery-plans với cùng phạm vi cặp và lastUpdatedAt,
//   đúng đường lưu của màn Kế hoạch giao (không có API, SP mới). Server kiểm quyền delivery-plan.edit và phạm vi nhà máy (G5).
// - "Tạo đề nghị mua" (AC-POS-01.92): POST /purchase-requests một dòng, như tab Gợi ý; số điền sẵn do server tính (scheduleDraft.purchasePrefill, G3).
// Chữ qua t, số qua fmt (US-ALL-04); thông báo lỗi server giữ nguyên (AC-ALL-04.4).
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listCatalogOptions, type Supplier } from '../catalog/catalogApi';
import { getWeek, saveWeek, type SaveResult } from '../delivery-plans/deliveryPlanApi';
import { todayIn } from '../delivery-plans/planView';
import { createRequests, type CreatedPurchaseRequest } from '../purchase-requests/purchaseRequestApi';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_WARN } from '../ui/styles';
import { supplierLabelText } from '../ui/supplierNames';
import type { DefaultSupplier, Projection } from './positionApi';
import { useDisplay } from './positionUi';
import { defaultDeliveryDate, kgToTons, mergeIntoWeek, parseKgInput, planWeekPath, purchasePrefill, suggestedFill, weekOfDate } from './scheduleDraft';
import { DateInput } from '../ui/DateInput';

export interface DialogPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

/** Dòng PO bấm "+ Lịch giao" (null = nút chung "PO bổ sung sau"). */
export interface DialogPo {
  poNumber: string;
  supplierCode: string;
  supplierName: string;
  remainingKg: number;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Danh sách NCC đang dùng (danh mục, có bộ nhớ đệm phía client); lỗi thì rỗng. */
function useSuppliers(): Supplier[] {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  useEffect(() => {
    listCatalogOptions('/suppliers', 'pageSize=all&sort=supplierName')
      .then((r) => setSuppliers(r.data.filter((s) => s.isActive)))
      .catch(() => setSuppliers([]));
  }, []);
  return suppliers;
}

/** NCC mặc định luôn có trong ô chọn (kể cả khi danh mục chưa tải xong). */
function withDefault(suppliers: Supplier[], def: DefaultSupplier | null): { supplierId: number; supplierCode: string; label: string }[] {
  const list = suppliers.map((s) => ({ supplierId: s.supplierId, supplierCode: s.supplierCode, label: supplierLabelText({ name: s.supplierName, shortName: s.shortName }) }));
  if (def && !list.some((s) => s.supplierId === def.supplierId)) list.unshift({ supplierId: def.supplierId, supplierCode: def.supplierCode, label: supplierLabelText({ name: def.supplierName, shortName: def.supplierShortName }) });
  return list;
}

/** Thông báo lỗi API: câu server + lỗi theo trường (nguyên văn). */
function apiMessages(err: unknown, fallback: string): string[] {
  if (!(err instanceof ApiError)) return [fallback];
  const out = [localizeApiMessage(err.message)];
  for (const d of err.details) if (d.message && d.message !== err.message) out.push(localizeApiMessage(d.message));
  return out;
}

export function QuickScheduleDialog({
  pair,
  po,
  projection,
  defaultSupplier,
  onClose,
  onSaved,
}: {
  pair: DialogPair;
  po: DialogPo | null;
  projection: Projection | null;
  defaultSupplier: DefaultSupplier | null;
  onClose(): void;
  onSaved(info: { kg: number; date: string; result: SaveResult }): void;
}) {
  const { t, fmt, kg, date } = useDisplay();
  const { user } = useAuth();
  const q = t.position.quickAdd;
  const today = todayIn(user?.timeZone ?? 'UTC');
  const suppliers = useSuppliers();
  const milestone = projection?.tier1.needByDate ?? null;
  const [deliveryDate, setDeliveryDate] = useState(() => defaultDeliveryDate(milestone, today));
  const [qty, setQty] = useState(() => (po ? String(Math.round(po.remainingKg)) : ''));
  const [supplierId, setSupplierId] = useState(() => (po ? '' : defaultSupplier ? String(defaultSupplier.supplierId) : ''));
  const [note, setNote] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [conflictLink, setConflictLink] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const suggestion = useMemo(() => suggestedFill(projection, po?.poNumber ?? null, today), [projection, po, today]);
  const options = useMemo(() => withDefault(suppliers, po ? null : defaultSupplier), [suppliers, po, defaultSupplier]);
  // Dòng PO: NCC theo PO (khóa); tra id theo mã NCC trong danh mục vì dòng PO của chi tiết chỉ có mã, tên.
  const poSupplier = po ? suppliers.find((s) => s.supplierCode === po.supplierCode) ?? null : null;

  function applySuggested() {
    if (!suggestion) return;
    setDeliveryDate(suggestion.date);
    setQty(String(suggestion.kg));
    setErrors([]);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors([]);
    setConflictLink(null);
    const chosen = po ? (poSupplier ? String(poSupplier.supplierId) : '') : supplierId;
    if (!chosen) return setErrors([q.needSupplier]);
    if (!ISO_DATE.test(deliveryDate)) return setErrors([q.badDate]);
    const kgValue = parseKgInput(qty);
    if (kgValue === null) return setErrors([q.badKg]);
    const weekStart = weekOfDate(deliveryDate);
    setSaving(true);
    try {
      // Tải ĐÚNG tuần của cặp (không lọc NCC, không ô tìm) để gửi lại đủ mọi dòng của phạm vi lưu.
      const week = await getWeek({ weekStart, factoryId: String(pair.factoryId), materialId: String(pair.materialId) });
      const merged = mergeIntoWeek(week.weekStart, week.lines, {
        factoryId: pair.factoryId,
        materialId: pair.materialId,
        supplierId: Number(chosen),
        poNumber: po?.poNumber ?? null,
        note: note.trim() || null,
        date: deliveryDate,
        tons: kgToTons(kgValue),
      });
      if (merged.kind === 'conflict') {
        setConflictLink(planWeekPath(pair.factoryId, pair.materialId, deliveryDate));
        return setErrors([q.conflict(po?.poNumber ?? '', date(deliveryDate), fmt.dec(merged.existingTons, 3))]);
      }
      const result = await saveWeek({ weekStart: week.weekStart, factoryId: pair.factoryId, materialId: pair.materialId, lines: merged.lines, lastUpdatedAt: week.lastUpdatedAt });
      onSaved({ kg: kgValue, date: deliveryDate, result });
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      if (err instanceof ApiError && err.status === 409) setConflictLink(planWeekPath(pair.factoryId, pair.materialId, deliveryDate));
      setErrors(apiMessages(err, q.saveError));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog title={q.title} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <p className="text-sm text-fg-muted">
          {pair.factoryCode} · {pair.materialCode} · {pair.materialName}
        </p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
          <dt className="text-fg-muted">{q.po}</dt>
          <dd className="font-medium [overflow-wrap:anywhere]">{po ? po.poNumber : q.poLater}</dd>
          {po && (
            <>
              <dt className="text-fg-muted">{q.supplier}</dt>
              <dd className="[overflow-wrap:anywhere]">
                {po.supplierCode} · {po.supplierName}
              </dd>
            </>
          )}
        </dl>
        {!po && (
          <Field label={q.supplier} hint={defaultSupplier ? q.supplierDefault(defaultSupplier.supplierCode) : q.supplierNoDefault}>
            {(c) => (
              <Select {...c} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                <option value="">{q.chooseSupplier}</option>
                {options.map((s) => (
                  <option key={s.supplierId} value={s.supplierId}>
                    {s.supplierCode} · {s.label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={q.date} hint={milestone ? q.dateFromMilestone(date(milestone)) : q.dateToday}>
            {(c) => <DateInput {...c} required min={today} value={deliveryDate} onChange={(value) => setDeliveryDate(value)} />}
          </Field>
          <Field label={q.kg} hint={po ? q.kgFromPo(kg(po.remainingKg)) : q.kgEmpty}>
            {(c) => <Input {...c} inputMode="numeric" autoComplete="off" required value={qty} onChange={(e) => setQty(e.target.value)} />}
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" disabled={!suggestion} onClick={applySuggested}>
            {q.useSuggestion}
          </Button>
          <span className="text-xs text-fg-muted">{suggestion ? q.suggestion(kg(suggestion.kg), date(suggestion.date)) : q.noSuggestion}</span>
        </div>
        <Field label={q.note}>{(c) => <Input {...c} value={note} maxLength={250} onChange={(e) => setNote(e.target.value)} />}</Field>
        {errors.length > 0 && (
          <div role="alert" className={`${ALERT_ERROR} flex flex-col gap-1`}>
            {errors.map((m, i) => (
              <span key={i}>{m}</span>
            ))}
            {conflictLink && (
              <Link className="font-medium underline" to={conflictLink}>
                {q.viewOnPlan}
              </Link>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link className="text-sm text-primary hover:underline" to={planWeekPath(pair.factoryId, pair.materialId, ISO_DATE.test(deliveryDate) ? deliveryDate : today)}>
            {q.viewOnPlan}
          </Link>
          <span className="flex gap-2">
            <Button onClick={onClose}>{t.common.cancel}</Button>
            <Button type="submit" variant="primary" loading={saving}>
              {saving ? q.saving : q.save}
            </Button>
          </span>
        </div>
      </form>
    </Dialog>
  );
}

export function CreatePurchaseDialog({
  pair,
  suggestion,
  shortage,
  defaultSupplier,
  onClose,
  onCreated,
}: {
  pair: DialogPair;
  suggestion: { suggestedKg: number; supplierId: number | null; needByDate: string } | null;
  shortage: { fromDate: string; kg: number } | null;
  defaultSupplier: DefaultSupplier | null;
  onClose(): void;
  onCreated(request: CreatedPurchaseRequest): void;
}) {
  const { t, kg, date } = useDisplay();
  const { user } = useAuth();
  const c = t.position.createPr;
  const today = todayIn(user?.timeZone ?? 'UTC');
  const suppliers = useSuppliers();
  const [prefill] = useState(() => purchasePrefill(suggestion, shortage, defaultSupplier?.supplierId ?? null, today));
  const [qty, setQty] = useState(prefill.qtyKg);
  const [supplierId, setSupplierId] = useState(prefill.supplierId);
  const [needBy, setNeedBy] = useState(prefill.needBy);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const options = useMemo(() => withDefault(suppliers, defaultSupplier), [suppliers, defaultSupplier]);
  const hint =
    prefill.source === 'SUGGESTION' ? c.fromSuggestion(kg(Number(prefill.qtyKg))) : prefill.source === 'SHORTAGE' && shortage ? c.fromShortage(kg(Number(prefill.qtyKg)), date(shortage.fromDate)) : c.noPrefill;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setErrors([]);
    const kgValue = parseKgInput(qty);
    if (kgValue === null) return setErrors([c.badQty]);
    setBusy(true);
    try {
      const [created] = await createRequests([
        { factoryId: pair.factoryId, materialId: pair.materialId, requestedQtyKg: kgValue, supplierId: supplierId === '' ? null : Number(supplierId), needByDate: needBy === '' ? null : needBy },
      ]);
      onCreated(created);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      setErrors(apiMessages(err, c.createError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={c.title} onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <p className="text-sm text-fg-muted">
          {pair.factoryCode} · {pair.materialCode} · {pair.materialName}
        </p>
        <p className={prefill.source === 'NONE' ? ALERT_WARN : 'text-sm text-fg-muted'}>{hint}</p>
        <Field label={c.qty}>
          {(f) => <Input {...f} inputMode="numeric" autoComplete="off" required value={qty} onChange={(e) => setQty(e.target.value)} />}
        </Field>
        <Field label={c.supplier}>
          {(f) => (
            <Select {...f} value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">{c.chooseSupplier}</option>
              {options.map((s) => (
                <option key={s.supplierId} value={s.supplierId}>
                  {s.supplierCode} · {s.label}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={c.needBy}>{(f) => <DateInput {...f} min={today} value={needBy} onChange={(value) => setNeedBy(value)} />}</Field>
        {errors.length > 0 && (
          <div role="alert" className={`${ALERT_ERROR} flex flex-col gap-1`}>
            {errors.map((m, i) => (
              <span key={i}>{m}</span>
            ))}
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary" loading={busy}>
            {busy ? c.submitting : c.submit}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
