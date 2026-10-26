// Hộp thoại sửa của màn hình Danh mục (F02b): thuộc tính NL, lead time NCC, xác nhận hai bước khi tắt theo dõi (BR-52), ghi đè
// ngưỡng theo cặp (BR-12a, cảnh báo mềm BR-12c), xóa ghi đè. Kiểm nhẹ ở giao diện cho tiện; luật thật do server kiểm và lỗi
// 400 / 403 / 404 / 409 của server hiện nguyên văn.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import { Dialog } from '../ui/Dialog';
import { ALERT_WARN, BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { listCatalog, listFactoryOptions, type Factory, type FactoryMaterial, type Material, type Supplier } from './catalogApi';
import {
  deleteThreshold,
  listThresholds,
  saveThreshold,
  updateMaterial,
  updateSupplierLeadTime,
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

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
      {hint && <span className="text-xs text-slate-500 dark:text-slate-400">{hint}</span>}
    </label>
  );
}

function ErrorLine({ text }: { text: string | null }) {
  return text ? (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {text}
    </p>
  ) : null;
}

function Buttons({ onClose, busy, submit }: { onClose(): void; busy: boolean; submit: string }) {
  return (
    <div className="flex justify-end gap-2">
      <button type="button" className={BUTTON} onClick={onClose}>
        Hủy
      </button>
      <button type="submit" className={BUTTON_PRIMARY} disabled={busy}>
        {busy ? 'Đang lưu…' : submit}
      </button>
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
  const [pic, setPic] = useState(material.pic ?? '');
  const [decimals, setDecimals] = useState(String(material.displayDecimals));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const displayDecimals = Number(decimals);
    if (!Number.isInteger(displayDecimals) || displayDecimals < 0 || displayDecimals > 3) return setError('Số lẻ hiển thị là số nguyên từ 0 đến 3');
    if (pic.trim().length > 100) return setError('PIC tối đa 100 ký tự');
    setBusy(true);
    try {
      await updateMaterial(material.materialId, { pic: pic.trim() || null, displayDecimals });
      onSaved(`Đã lưu thuộc tính nguyên liệu ${material.materialCode}`);
    } catch (err) {
      setError(errorText(err, 'Không lưu được'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Sửa nguyên liệu ${material.materialCode}`} onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {material.materialName}. Mã, tên, Category, Nhóm lấy từ Master Data nên không sửa ở đây; nạp lại Master không ghi đè PIC và số lẻ.
        </p>
        <Field label="PIC (người phụ trách, tối đa 100 ký tự)">
          <input className={INPUT} value={pic} maxLength={100} onChange={(e) => setPic(e.target.value)} />
        </Field>
        <Field label="Số lẻ hiển thị (0–3)">
          <input className={INPUT} type="number" min={0} max={3} step={1} inputMode="numeric" value={decimals} onChange={(e) => setDecimals(e.target.value)} required />
        </Field>
        <ErrorLine text={error} />
        <Buttons onClose={onClose} busy={busy} submit="Lưu" />
      </form>
    </Dialog>
  );
}

export function EditLeadTimeDialog({ supplier, onClose, onSaved }: { supplier: Supplier; onClose(): void; onSaved(message: string): void }) {
  const [days, setDays] = useState(supplier.leadTimeDays === null ? '' : String(supplier.leadTimeDays));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const leadTimeDays = days.trim() === '' ? null : Number(days);
    if (leadTimeDays !== null && (!Number.isInteger(leadTimeDays) || leadTimeDays < 0 || leadTimeDays > 365)) return setError('Lead time là số nguyên ngày từ 0 đến 365, hoặc để trống');
    setBusy(true);
    try {
      await updateSupplierLeadTime(supplier.supplierId, leadTimeDays);
      onSaved(`Đã lưu lead time của ${supplier.supplierCode}`);
    } catch (err) {
      setError(errorText(err, 'Không lưu được'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={`Sửa lead time ${supplier.supplierCode}`} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm text-slate-600 dark:text-slate-400">{supplier.supplierName}. Chỉ lead time sửa được; còn lại lấy từ Master Data.</p>
        <Field label="Lead time (ngày, 0–365; để trống = chưa có)">
          <input className={INPUT} type="number" min={0} max={365} step={1} inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value)} />
        </Field>
        <ErrorLine text={error} />
        <Buttons onClose={onClose} busy={busy} submit="Lưu" />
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
    <Dialog title="Tắt theo dõi cặp còn đơn mua hàng" onClose={props.onClose} wide>
      <div className="flex flex-col gap-3">
        <p className={ALERT_WARN}>Cặp này vẫn còn đơn mua hàng đang chờ nhận, bạn có chắc chắn?</p>
        <p className="text-sm">
          Cặp <b>{props.pair.factoryCode}</b> / <b>{props.pair.materialCode}</b>. {props.serverMessage.split(';')[0]}.
        </p>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Tắt theo dõi thì cặp ẩn khỏi bảng vị thế và đề xuất giao; dữ liệu đã nạp vẫn giữ và có thể bật lại.
        </p>
        <ErrorLine text={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={props.onClose}>
            Giữ theo dõi
          </button>
          <button type="button" className={BUTTON_DANGER} disabled={busy} onClick={confirm}>
            {busy ? 'Đang tắt…' : 'Vẫn tắt theo dõi'}
          </button>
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
    listCatalog('/factory-materials', `factoryId=${factoryId}&pageSize=all&sort=materialCode`, controller.signal)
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
    if (!target) return setError('Chọn nhà máy và nguyên liệu');
    const parsed = {
      warningDays: parseOptional(values.warningDays),
      overstockDays: parseOptional(values.overstockDays),
      safetyDays: parseOptional(values.safetyDays),
      deliveryDays: parseOptional(values.deliveryDays),
      deliveryQtyKg: parseOptional(values.deliveryQtyKg),
    };
    if (Object.values(parsed).some((v) => v === undefined)) return setError('Các ô số phải là số hoặc để trống');
    const payload: ThresholdValues = { ...(parsed as Omit<ThresholdValues, 'note'>), note: values.note.trim() || null };
    setBusy(true);
    try {
      const result = await saveThreshold(target.factoryId, target.materialId, payload);
      const message = `Đã lưu ngưỡng ghi đè của ${target.factoryCode}/${target.materialCode}`;
      if (result.warnings.length > 0) {
        setWarnings(result.warnings);
        props.onSaved(message);
      } else {
        props.onSaved(message);
        props.onClose();
      }
    } catch (err) {
      setError(errorText(err, 'Không lưu được'));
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
      props.onSaved(`Đã xóa ghi đè của ${target.factoryCode}/${target.materialCode}, cặp dùng lại ngưỡng mặc định`);
      props.onClose();
    } catch (err) {
      setError(errorText(err, 'Không xóa được'));
      setAskDelete(false);
    } finally {
      setBusy(false);
    }
  }

  const cfg = props.config;
  const defaults = cfg ? `Mặc định chung: Critical ${cfg.criticalDays}, Warning ${cfg.warningDays}, Overstock ${cfg.overstockDays} ngày.` : undefined;

  if (warnings) {
    return (
      <Dialog title="Đã lưu ghi đè ngưỡng" onClose={props.onClose} wide>
        <div className="flex flex-col gap-3">
          {warnings.map((w) => (
            <p key={w.code} role="status" className={ALERT_WARN}>
              {w.message}
            </p>
          ))}
          <div className="flex justify-end">
            <button type="button" className={BUTTON_PRIMARY} onClick={props.onClose}>
              Đã hiểu
            </button>
          </div>
        </div>
      </Dialog>
    );
  }

  if (askDelete && target) {
    return (
      <Dialog title="Xóa ghi đè ngưỡng" onClose={() => setAskDelete(false)}>
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            Xóa ghi đè của <b>{target.factoryCode}</b> / <b>{target.materialCode}</b>? Cặp dùng lại ngưỡng mặc định trong Cấu hình chung.
          </p>
          <ErrorLine text={error} />
          <div className="flex justify-end gap-2">
            <button type="button" className={BUTTON} onClick={() => setAskDelete(false)}>
              Hủy
            </button>
            <button type="button" className={BUTTON_DANGER} disabled={busy} onClick={remove}>
              {busy ? 'Đang xóa…' : 'Xóa ghi đè'}
            </button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={target ? `Ngưỡng ghi đè ${target.factoryCode} / ${target.materialCode}` : 'Thêm ghi đè ngưỡng'} onClose={props.onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        {props.target ? (
          <p className="text-sm text-slate-600 dark:text-slate-400">{props.target.materialName}</p>
        ) : (
          <>
            <Field label="Nhà máy">
              <select className={INPUT} value={factoryId} onChange={(e) => { setFactoryId(e.target.value); setMaterialId(''); setExisting(null); }} required>
                <option value="">Chọn nhà máy</option>
                {factories.map((f) => (
                  <option key={f.factoryId} value={f.factoryId}>
                    {f.factoryCode}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Nguyên liệu">
              <select className={INPUT} value={materialId} onChange={(e) => setMaterialId(e.target.value)} disabled={!factoryId} required>
                <option value="">Chọn nguyên liệu</option>
                {pairs.map((p) => (
                  <option key={p.materialId} value={p.materialId}>
                    {p.materialCode} — {p.materialName}
                  </option>
                ))}
              </select>
            </Field>
          </>
        )}
        {existing && <p className="text-xs text-slate-500 dark:text-slate-400">Đang sửa ghi đè hiện có (cập nhật bởi {existing.updatedByName ?? '—'}).</p>}
        <p className="text-xs text-slate-600 dark:text-slate-400">Ô để trống = dùng mặc định. {defaults}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Warning (ngày)" hint="Lớn hơn Critical chung, nhỏ hơn Overstock hiệu lực (BR-12a)">
            <input className={INPUT} inputMode="decimal" value={values.warningDays} onChange={set('warningDays')} />
          </Field>
          <Field label="Overstock (ngày)" hint="Lớn hơn Warning hiệu lực">
            <input className={INPUT} inputMode="decimal" value={values.overstockDays} onChange={set('overstockDays')} />
          </Field>
          <Field label="Số ngày an toàn (0–365)" hint="Để trống = Critical chung (BR-35)">
            <input className={INPUT} inputMode="decimal" value={values.safetyDays} onChange={set('safetyDays')} />
          </Field>
          <Field label="N riêng (1–365 ngày)" hint="Số ngày tiêu hao mỗi lần giao (BR-36a)">
            <input className={INPUT} inputMode="decimal" value={values.deliveryDays} onChange={set('deliveryDays')} />
          </Field>
          <Field label="Định mức một chuyến (kg)" hint="Số kg nguyên > 0. Lớn hơn nhu cầu tháng thì chỉ cảnh báo, vẫn lưu (BR-12c)">
            <input className={INPUT} inputMode="numeric" value={values.deliveryQtyKg} onChange={set('deliveryQtyKg')} />
          </Field>
        </div>
        <Field label="Ghi chú (tối đa 250 ký tự)">
          <textarea className={INPUT} rows={2} maxLength={250} value={values.note} onChange={set('note')} />
        </Field>
        <ErrorLine text={error} />
        <div className="flex flex-wrap justify-between gap-2">
          <div>
            {existing && props.canDelete && (
              <button type="button" className={`${BUTTON} text-red-700 dark:text-red-400`} onClick={() => setAskDelete(true)}>
                Xóa ghi đè
              </button>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className={BUTTON} onClick={props.onClose}>
              Hủy
            </button>
            <button type="submit" className={BUTTON_PRIMARY} disabled={busy || !target}>
              {busy ? 'Đang lưu…' : 'Lưu ghi đè'}
            </button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
