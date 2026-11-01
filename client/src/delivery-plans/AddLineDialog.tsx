// Hộp thoại "Thêm dòng" của lưới kế hoạch giao (F07): chọn nhà máy, nguyên liệu, PO còn lại (FIFO) hoặc không PO, nhà cung cấp, ghi chú.
// Chọn PO thì nhà cung cấp điền theo PO. Chỉ thêm dòng vào bản nháp trên màn hình; kiểm thật và ghi do server khi bấm Lưu kế hoạch.
// Chữ qua t, số qua fmt (US-ALL-04); lỗi cất dạng hàm để đổi ngôn ngữ khi hộp thoại đang mở vẫn đúng.
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { listCatalog, listFactoryOptions, type Factory, type FactoryMaterial, type Supplier } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { held, type Held } from '../purchase-requests/heldMessage';
import { Dialog } from '../ui/Dialog';
import { BUTTON, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { listPoOptions, type PoOption } from './deliveryPlanApi';

export interface NewLine {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  poNumber: string | null;
  note: string | null;
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {label}
      {children}
    </label>
  );
}

export function AddLineDialog({ defaultFactoryId, onClose, onAdd }: { defaultFactoryId?: string; onClose(): void; onAdd(line: NewLine): void }) {
  const { t, fmt } = useI18n();
  const d = t.deliveryPlans.dialog;
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<FactoryMaterial[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pos, setPos] = useState<PoOption[]>([]);
  const [factoryId, setFactoryId] = useState(defaultFactoryId ?? '');
  const [materialId, setMaterialId] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<Held | null>(null);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalog('/suppliers', 'pageSize=all&sort=supplierName').then((r) => setSuppliers(r.data.filter((s) => s.isActive))).catch(() => setSuppliers([]));
  }, []);

  useEffect(() => {
    setMaterialId('');
    setMaterials([]);
    if (!factoryId) return;
    const controller = new AbortController();
    listCatalog('/factory-materials', `factoryId=${factoryId}&pageSize=all&sort=materialCode`, controller.signal)
      .then((res) => setMaterials(res.data.filter((m) => m.isActive)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [factoryId]);

  useEffect(() => {
    setPoNumber('');
    setPos([]);
    if (!factoryId || !materialId) return;
    const controller = new AbortController();
    listPoOptions(Number(factoryId), Number(materialId), controller.signal)
      .then(setPos)
      .catch(() => undefined);
    return () => controller.abort();
  }, [factoryId, materialId]);

  function pickPo(value: string) {
    setPoNumber(value);
    const po = pos.find((p) => p.poNumber === value);
    if (po) setSupplierId(String(po.supplierId));
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const factory = factories.find((f) => String(f.factoryId) === factoryId);
    const material = materials.find((m) => String(m.materialId) === materialId);
    const supplier = suppliers.find((s) => String(s.supplierId) === supplierId);
    if (!factory || !material) return setError(held((m) => m.deliveryPlans.dialog.needFactoryMaterial));
    if (!supplier) return setError(held((m) => m.deliveryPlans.dialog.needSupplier));
    onAdd({
      factoryId: factory.factoryId,
      factoryCode: factory.factoryCode,
      materialId: material.materialId,
      materialCode: material.materialCode,
      materialName: material.materialName,
      supplierId: supplier.supplierId,
      supplierCode: supplier.supplierCode,
      supplierName: supplier.supplierName,
      poNumber: poNumber || null,
      note: note.trim() || null,
    });
  }

  const poLocksSupplier = poNumber !== '';
  return (
    <Dialog title={d.title} onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Field label={d.factory}>
          <select className={INPUT} value={factoryId} onChange={(e) => setFactoryId(e.target.value)}>
            <option value="">{d.chooseFactory}</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
                {f.factoryName ? ` · ${f.factoryName}` : ''}
              </option>
            ))}
          </select>
        </Field>
        <Field label={d.material}>
          <select className={INPUT} value={materialId} onChange={(e) => setMaterialId(e.target.value)} disabled={!factoryId}>
            <option value="">{factoryId ? d.chooseMaterial : d.chooseFactoryFirst}</option>
            {materials.map((m) => (
              <option key={m.materialId} value={m.materialId}>
                {m.materialCode} · {m.materialName}
              </option>
            ))}
          </select>
        </Field>
        <Field label={d.po}>
          <select className={INPUT} value={poNumber} onChange={(e) => pickPo(e.target.value)} disabled={!materialId}>
            <option value="">{d.noPo}</option>
            {pos.map((p) => (
              <option key={p.poNumber} value={p.poNumber}>
                {d.poOption(p.poNumber, p.supplierCode, fmt.dec(p.remaining, 3))}
              </option>
            ))}
          </select>
        </Field>
        <Field label={d.supplier}>
          <select className={INPUT} value={supplierId} onChange={(e) => setSupplierId(e.target.value)} disabled={poLocksSupplier}>
            <option value="">{d.chooseSupplier}</option>
            {suppliers.map((s) => (
              <option key={s.supplierId} value={s.supplierId}>
                {s.supplierCode} · {s.supplierName}
              </option>
            ))}
          </select>
        </Field>
        <Field label={d.note}>
          <input className={INPUT} value={note} maxLength={250} onChange={(e) => setNote(e.target.value)} />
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
          <button type="submit" className={BUTTON_PRIMARY}>
            {d.submit}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
