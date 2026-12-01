// Hộp thoại sửa của màn hình Danh mục (F02b): thuộc tính NL, lead time NCC, xác nhận hai bước khi tắt theo dõi (BR-52), ghi đè
// ngưỡng theo cặp (BR-12a, cảnh báo mềm BR-12c), xóa ghi đè. Kiểm nhẹ ở giao diện cho tiện; luật thật do server kiểm và lỗi
// 400 / 403 / 404 / 409 của server hiện nguyên văn.
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError , localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { FieldBox as Field, Input, Select, Textarea } from '../ui/Field';
import { Button } from '../ui/Button';
import { ALERT_ERROR, ALERT_WARN } from '../ui/styles';
import { listCatalogOptions, listFactoryOptions, type Factory, type FactoryMaterial, type Material, type Supplier } from './catalogApi';
import {
  deleteThreshold,
  listThresholds,
  saveThreshold,
  updateMaterial,
  updateSupplierLeadTime,
  updateSupplierShortName,
  type DeliveryQtyWarning,
  type SystemConfig,
  type Threshold,
  type ThresholdValues,
} from './catalogWriteApi';

/** null khi là 401 (AuthProvider đưa về trang đăng nhập). */
export function errorText(err: unknown, fallback: string): string | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null;
    const details = err.details.map((d) => (d.field ? `${d.field}: ${d.message}` : d.message)).filter((m) => m !== err.message);
    return details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
  }
  return fallback;
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className={ALERT_ERROR}>
      {localizeApiMessage(text)}
    </p>
  ) : null;
}

function Buttons({ onClose, busy, submit }: { onClose(): void; busy: boolean; submit: string }) {
  const { t } = useI18n();
  return (
    <div className="flex justify-end gap-2">
      <Button onClick={onClose}>
        {t.catalog.common.cancel}
      </Button>
      <Button variant="primary" type="submit" disabled={busy}>
        {busy ? t.catalog.common.saving : submit}
      </Button>
    </div>
  );
}

/** Ô để trống = null. Không phải số → undefined. */
function parseOptional(text: string): number | null | undefined {
  const t = text.trim().replace(',', '.');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

const text = (v: number | null) => (v === null ? '' : String(v));

export function EditMaterialDialog({ material, onClose, onSaved }: { material: Material; onClose(): void; onSaved(message: string): void }) {
  const { t } = useI18n();
  const [pic, setPic] = useState(material.pic ?? '');
  const [decimals, setDecimals] = useState(String(material.displayDecimals));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const displayDecimals = Number(decimals);
    if (!Number.isInteger(displayDecimals) || displayDecimals < 0 || displayDecimals > 3) return setError(t.catalog.editMaterial.badDecimals);
    if (pic.trim().length > 100) return setError(t.catalog.editMaterial.picTooLong);
    setBusy(true);
    try {
      await updateMaterial(material.materialId, { pic: pic.trim() || null, displayDecimals });
      onSaved(t.catalog.editMaterial.saved(material.materialCode));
    } catch (err) {
      setError(errorText(err, t.catalog.common.saveFailed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.catalog.editMaterial.title(material.materialCode)} onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm text-fg-muted">{t.catalog.editMaterial.intro(material.materialName)}</p>
        <Field label={t.catalog.editMaterial.pic}>
          <Input value={pic} maxLength={100} onChange={(e) => setPic(e.target.value)} />
        </Field>
        <Field label={t.catalog.editMaterial.decimals}>
          <Input type="number" min={0} max={3} step={1} inputMode="numeric" value={decimals} onChange={(e) => setDecimals(e.target.value)} required />
        </Field>
        <ErrorLine text={error} />
        <Buttons onClose={onClose} busy={busy} submit={t.catalog.common.save} />
      </form>
    </Dialog>
  );
}

/** Độ dài tối đa của tên viết tắt NCC (Q-130); server kiểm lại (domain checkShortName, SP). */
export const SHORT_NAME_MAX = 30;

/** Sửa NCC: lead time (BR-31) và tên viết tắt (Q-130). Chỉ gọi API của trường nào đổi; tên viết tắt gọi trước vì có thể bị 409 (trùng), lead time đã kiểm ở trên. */
export function EditSupplierDialog({ supplier, onClose, onSaved }: { supplier: Supplier; onClose(): void; onSaved(message: string): void }) {
  const { t } = useI18n();
  const [days, setDays] = useState(supplier.leadTimeDays === null ? '' : String(supplier.leadTimeDays));
  const [shortName, setShortName] = useState(supplier.shortName ?? '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const leadTimeDays = days.trim() === '' ? null : Number(days);
    if (leadTimeDays !== null && (!Number.isInteger(leadTimeDays) || leadTimeDays < 0 || leadTimeDays > 365)) return setError(t.catalog.editLeadTime.bad);
    const short = shortName.trim();
    if (short.length > SHORT_NAME_MAX) return setError(t.catalog.editLeadTime.shortBad(SHORT_NAME_MAX));
    setBusy(true);
    try {
      if (short !== (supplier.shortName ?? '')) await updateSupplierShortName(supplier.supplierId, short === '' ? null : short);
      if (leadTimeDays !== supplier.leadTimeDays) await updateSupplierLeadTime(supplier.supplierId, leadTimeDays);
      onSaved(t.catalog.editLeadTime.saved(supplier.supplierCode));
    } catch (err) {
      setError(errorText(err, t.catalog.common.saveFailed));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.catalog.editLeadTime.title(supplier.supplierCode)} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm text-fg-muted">{t.catalog.editLeadTime.intro(supplier.supplierName)}</p>
        <Field label={t.catalog.editLeadTime.shortLabel} hint={t.catalog.editLeadTime.shortHint(shortName.length, SHORT_NAME_MAX)}>
          <Input value={shortName} maxLength={SHORT_NAME_MAX} autoComplete="off" onChange={(e) => setShortName(e.target.value)} />
        </Field>
        <Field label={t.catalog.editLeadTime.label}>
          <Input type="number" min={0} max={365} step={1} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
        <ErrorLine text={error} />
        <Buttons onClose={onClose} busy={busy} submit={t.catalog.common.save} />
      </form>
    </Dialog>
  );
}

/** Bước hai của BR-52: server đã trả 409 vì cặp còn PO Pending; hỏi lại trước khi gửi confirmDeactivate = true. */
export function ConfirmDeactivateDialog(props: {
  pair: { factoryCode: string; materialCode: string };
  serverMessage: string;
  onClose(): void;
  onConfirm(): Promise<string | null>;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function confirm() {
    setBusy(true);
    setError(null);
    const failure = await props.onConfirm();
    setBusy(false);
    if (failure) setError(failure);
  }
  return (
    <Dialog title={t.catalog.confirmDeactivate.title} onClose={props.onClose} wide>
      <div className="flex flex-col gap-3">
        <p className={ALERT_WARN}>{t.catalog.confirmDeactivate.warning}</p>
        <p className="text-sm">
          {t.catalog.confirmDeactivate.pair} <b>{props.pair.factoryCode}</b> / <b>{props.pair.materialCode}</b>. {props.serverMessage.split(';')[0]}.
        </p>
        <p className="text-sm text-fg-muted">{t.catalog.confirmDeactivate.effect}</p>
        <ErrorLine text={error} />
        <div className="flex justify-end gap-2">
          <Button onClick={props.onClose}>
            {t.catalog.confirmDeactivate.keep}
          </Button>
          <Button variant="danger" disabled={busy} onClick={confirm}>
            {busy ? t.catalog.confirmDeactivate.busy : t.catalog.confirmDeactivate.confirm}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

export interface PairRef {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

/**
 * Ghi đè ngưỡng của một cặp. `target` null = chọn nhà máy và nguyên liệu trong hộp thoại (nút "Thêm ghi đè").
 * Ô để trống = dùng mặc định. Sau khi lưu mà server trả cảnh báo mềm BR-12c thì giữ hộp thoại để người dùng đọc (đã lưu).
 */
export function ThresholdDialog(props: {
  target: PairRef | null;
  config: SystemConfig | null;
  canDelete: boolean;
  onClose(): void;
  onSaved(message: string): void;
}) {
  const { t, fmt } = useI18n();
  const [target, setTarget] = useState<PairRef | null>(props.target);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [pairs, setPairs] = useState<FactoryMaterial[]>([]);
  const [factoryId, setFactoryId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [values, setValues] = useState({ warningDays: '', overstockDays: '', safetyDays: '', deliveryDays: '', deliveryQtyKg: '', note: '' });
  const [existing, setExisting] = useState<Threshold | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [warnings, setWarnings] = useState<DeliveryQtyWarning[] | null>(null);
  const [askDelete, setAskDelete] = useState(false);

  useEffect(() => {
    if (props.target) return;
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, [props.target]);

  useEffect(() => {
    if (props.target || !factoryId) {
      setPairs([]);
      return;
    }
    const controller = new AbortController();
    listCatalogOptions('/factory-materials', `factoryId=${factoryId}&pageSize=all&sort=materialCode`, controller.signal)
      .then((res) => setPairs(res.data.filter((p) => p.isActive)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [factoryId, props.target]);

  // Chọn xong cặp (hoặc mở từ một cặp): nạp ghi đè hiện có để sửa tiếp.
  useEffect(() => {
    if (!target) {
      setExisting(null);
      return;
    }
    const controller = new AbortController();
    listThresholds(`factoryId=${target.factoryId}&materialId=${target.materialId}&pageSize=all`, controller.signal)
      .then((res) => {
        const row = res.data[0] ?? null;
        setExisting(row);
        if (row) {
          setValues({
            warningDays: text(row.warningDays),
            overstockDays: text(row.overstockDays),
            safetyDays: text(row.safetyDays),
            deliveryDays: text(row.deliveryDays),
            deliveryQtyKg: text(row.deliveryQtyKg),
            note: row.note ?? '',
          });
        } else {
          setValues({ warningDays: '', overstockDays: '', safetyDays: '', deliveryDays: '', deliveryQtyKg: '', note: '' });
        }
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [target]);

  useEffect(() => {
    if (props.target) return;
    const pair = pairs.find((p) => String(p.materialId) === materialId);
    const factory = factories.find((f) => String(f.factoryId) === factoryId);
    setTarget(pair && factory ? { factoryId: factory.factoryId, factoryCode: factory.factoryCode, materialId: pair.materialId, materialCode: pair.materialCode, materialName: pair.materialName } : null);
  }, [props.target, pairs, factories, factoryId, materialId]);

  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!target) return setError(t.catalog.thresholdDialog.needPair);
    const parsed = {
      warningDays: parseOptional(values.warningDays),
      overstockDays: parseOptional(values.overstockDays),
      safetyDays: parseOptional(values.safetyDays),
      deliveryDays: parseOptional(values.deliveryDays),
      deliveryQtyKg: parseOptional(values.deliveryQtyKg),
    };
    if (Object.values(parsed).some((v) => v === undefined)) return setError(t.catalog.thresholdDialog.needNumbers);
    const payload: ThresholdValues = { ...(parsed as Omit<ThresholdValues, 'note'>), note: values.note.trim() || null };
    setBusy(true);
    try {
      const result = await saveThreshold(target.factoryId, target.materialId, payload);
      const message = t.catalog.thresholdDialog.saved(`${target.factoryCode}/${target.materialCode}`);
      if (result.warnings.length > 0) {
        setWarnings(result.warnings);
        props.onSaved(message);
      } else {
        props.onSaved(message);
        props.onClose();
      }
    } catch (err) {
      setError(errorText(err, t.catalog.common.saveFailed));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!target) return;
    setBusy(true);
    setError(null);
    try {
      await deleteThreshold(target.factoryId, target.materialId);
      props.onSaved(t.catalog.thresholdDialog.deleted(`${target.factoryCode}/${target.materialCode}`));
      props.onClose();
    } catch (err) {
      setError(errorText(err, t.catalog.thresholdDialog.deleteFailed));
      setAskDelete(false);
    } finally {
      setBusy(false);
    }
  }

  const cfg = props.config;
  const defaults = cfg
    ? t.catalog.thresholdDialog.defaults(fmt.dec(cfg.criticalDays, 3), fmt.dec(cfg.warningDays, 3), fmt.dec(cfg.overstockDays, 3))
    : undefined;

  if (warnings) {
    return (
      <Dialog title={t.catalog.thresholdDialog.savedTitle} onClose={props.onClose} wide>
        <div className="flex flex-col gap-3">
          {warnings.map((w) => (
            <p key={w.code} role="status" className={ALERT_WARN}>
              {w.message}
            </p>
          ))}
          <div className="flex justify-end">
            <Button variant="primary" onClick={props.onClose}>
              {t.catalog.thresholdDialog.understood}
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  if (askDelete && target) {
    return (
      <Dialog title={t.catalog.thresholdDialog.deleteTitle} onClose={() => setAskDelete(false)}>
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            {t.catalog.thresholdDialog.deleteQuestionBefore} <b>{target.factoryCode}</b> / <b>{target.materialCode}</b>
            {t.catalog.thresholdDialog.deleteQuestionAfter}
          </p>
          <ErrorLine text={error} />
          <div className="flex justify-end gap-2">
            <Button onClick={() => setAskDelete(false)}>
              {t.catalog.common.cancel}
            </Button>
            <Button variant="danger" disabled={busy} onClick={remove}>
              {busy ? t.catalog.thresholdDialog.deleting : t.catalog.thresholdDialog.deleteOverride}
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={target ? t.catalog.thresholdDialog.titleFor(target.factoryCode, target.materialCode) : t.catalog.thresholdDialog.titleAdd} onClose={props.onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        {props.target ? (
          <p className="text-sm text-fg-muted">{props.target.materialName}</p>
        ) : (
          <>
            <Field label={t.catalog.thresholdDialog.factory}>
              <Select value={factoryId} onChange={(e) => { setFactoryId(e.target.value); setMaterialId(''); setExisting(null); }} required>
                <option value="">{t.catalog.thresholdDialog.pickFactory}</option>
                {factories.map((f) => (
                  <option key={f.factoryId} value={f.factoryId}>
                    {f.factoryCode}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label={t.catalog.thresholdDialog.material}>
              <Select value={materialId} onChange={(e) => setMaterialId(e.target.value)} disabled={!factoryId} required>
                <option value="">{t.catalog.thresholdDialog.pickMaterial}</option>
                {pairs.map((p) => (
                  <option key={p.materialId} value={p.materialId}>
                    {p.materialCode} — {p.materialName}
                  </option>
                ))}
              </Select>
            </Field>
          </>
        )}
        {existing && <p className="text-xs text-fg-muted">{t.catalog.thresholdDialog.editingExisting(existing.updatedByName ?? '—')}</p>}
        <p className="text-xs text-fg-muted">
          {t.catalog.thresholdDialog.emptyMeansDefault} {defaults}
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t.catalog.thresholdDialog.warning} hint={t.catalog.thresholdDialog.warningHint}>
            <Input inputMode="decimal" value={values.warningDays} onChange={set('warningDays')} />
          </Field>
          <Field label={t.catalog.thresholdDialog.overstock} hint={t.catalog.thresholdDialog.overstockHint}>
            <Input inputMode="decimal" value={values.overstockDays} onChange={set('overstockDays')} />
          </Field>
          <Field label={t.catalog.thresholdDialog.safety} hint={t.catalog.thresholdDialog.safetyHint}>
            <Input inputMode="decimal" value={values.safetyDays} onChange={set('safetyDays')} />
          </Field>
          <Field label={t.catalog.thresholdDialog.ownN} hint={t.catalog.thresholdDialog.ownNHint}>
            <Input inputMode="decimal" value={values.deliveryDays} onChange={set('deliveryDays')} />
          </Field>
          <Field label={t.catalog.thresholdDialog.quota} hint={t.catalog.thresholdDialog.quotaHint}>
            <Input inputMode="numeric" value={values.deliveryQtyKg} onChange={set('deliveryQtyKg')} />
          </Field>
        </div>
        <Field label={t.catalog.thresholdDialog.note}>
          <Textarea rows={2} maxLength={250} value={values.note} onChange={set('note')} />
        </Field>
        <ErrorLine text={error} />
        <div className="flex flex-wrap justify-between gap-2">
          <div>
            {existing && props.canDelete && (
              <Button variant="danger" onClick={() => setAskDelete(true)}>
                {t.catalog.thresholdDialog.deleteOverride}
              </Button>
            )}
          </div>
          <div className="flex gap-2">
            <Button onClick={props.onClose}>
              {t.catalog.common.cancel}
            </Button>
            <Button variant="primary" type="submit" disabled={busy || !target}>
              {busy ? t.catalog.common.saving : t.catalog.thresholdDialog.saveOverride}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
