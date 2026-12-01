// Hộp thoại "Thêm dòng" của lưới kế hoạch giao (F07): chọn nhà máy, nguyên liệu, PO còn lại (FIFO) hoặc không PO, nhà cung cấp, ghi chú.
// Chọn PO thì nhà cung cấp điền theo PO. Chỉ thêm dòng vào bản nháp trên màn hình; kiểm thật và ghi do server khi bấm Lưu kế hoạch.
// Chữ qua t, số qua fmt (US-ALL-04); lỗi cất dạng hàm để đổi ngôn ngữ khi hộp thoại đang mở vẫn đúng.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { listCatalogOptions, listFactoryOptions, type Factory, type FactoryMaterial, type Supplier } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { held, type Held } from '../purchase-requests/heldMessage';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, ALERT_WARN } from '../ui/styles';
import { listPoOptions, type PoOption } from './deliveryPlanApi';
import { Button } from '../ui/Button';
import { Field, Input, Select } from '../ui/Field';
import { supplierLabelText } from '../ui/supplierNames';

export interface NewLine {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  /** Tên viết tắt NCC (Q-130); null = chưa có. */
  supplierShortName: string | null;
  poNumber: string | null;
  note: string | null;
}

/** Giá trị điền sẵn khi mở từ chi tiết cặp ở Vị thế (AC-SUP-06.11, .12): chỉ id và số PO, KHÔNG có số lượng (G3). */
export interface AddLinePrefill {
  factoryId: string;
  materialId: string;
  poNumber: string;
  supplierId: string;
  /** Số PO trong URL không còn trong danh sách PO còn lại: hộp mở ở "Không PO" kèm một dòng nêu số PO. */
  missingPo: string | null;
}

export function AddLineDialog({ defaultFactoryId, prefill: prefillProp, onClose, onAdd }: { defaultFactoryId?: string; prefill?: AddLinePrefill; onClose(): void; onAdd(line: NewLine): void }) {
  const { t, fmt } = useI18n();
  const d = t.deliveryPlans.dialog;
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<FactoryMaterial[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pos, setPos] = useState<PoOption[]>([]);
  // Điền sẵn dùng một lần: người dùng đổi nhà máy hoặc nguyên liệu thì bỏ (các ô sau chạy theo quy tắc cũ).
  const prefill = useRef(prefillProp ?? null);
  const [factoryId, setFactoryId] = useState(prefillProp?.factoryId ?? defaultFactoryId ?? '');
  const [materialId, setMaterialId] = useState(prefillProp?.materialId ?? '');
  const [poNumber, setPoNumber] = useState('');
  const [supplierId, setSupplierId] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<Held | null>(null);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listCatalogOptions('/suppliers', 'pageSize=all&sort=supplierName').then((r) => setSuppliers(r.data.filter((s) => s.isActive))).catch(() => setSuppliers([]));
  }, []);

  useEffect(() => {
    if (!prefill.current) setMaterialId('');
    setMaterials([]);
    if (!factoryId) return;
    const controller = new AbortController();
    listCatalogOptions('/factory-materials', `factoryId=${factoryId}&pageSize=all&sort=materialCode`, controller.signal)
      .then((res) => setMaterials(res.data.filter((m) => m.isActive)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [factoryId]);

  useEffect(() => {
    if (!prefill.current) setPoNumber('');
    setPos([]);
    if (!factoryId || !materialId) return;
    const controller = new AbortController();
    listPoOptions(Number(factoryId), Number(materialId), controller.signal)
      .then((list) => {
        setPos(list);
        const pre = prefill.current;
        prefill.current = null;
        if (pre && pre.poNumber && list.some((p) => p.poNumber === pre.poNumber)) {
          setPoNumber(pre.poNumber);
          setSupplierId(pre.supplierId);
        }
      })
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
      supplierShortName: supplier.shortName,
      poNumber: poNumber || null,
      note: note.trim() || null,
    });
  }

  const poLocksSupplier = poNumber !== '';
  return (
    <Dialog title={d.title} onClose={onClose} wide>
      <form onSubmit={submit} className="flex flex-col gap-3">
        {prefillProp?.missingPo && (
          <p role="status" className={ALERT_WARN}>
            {d.poGone(prefillProp.missingPo)}
          </p>
        )}
        <Field label={d.factory}>
          {(c) => (
            <Select {...c} value={factoryId} onChange={(e) => ((prefill.current = null), setFactoryId(e.target.value))}>
            <option value="">{d.chooseFactory}</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
                {f.factoryName ? ` · ${f.factoryName}` : ''}
              </option>
            ))}
            </Select>
          )}
        </Field>
        <Field label={d.material}>
          {(c) => (
            <Select {...c} value={materialId} onChange={(e) => ((prefill.current = null), setMaterialId(e.target.value))} disabled={!factoryId}>
            <option value="">{factoryId ? d.chooseMaterial : d.chooseFactoryFirst}</option>
            {materials.map((m) => (
              <option key={m.materialId} value={m.materialId}>
                {m.materialCode} · {m.materialName}
              </option>
            ))}
            </Select>
          )}
        </Field>
        <Field label={d.po}>
          {(c) => (
            <Select {...c} value={poNumber} onChange={(e) => pickPo(e.target.value)} disabled={!materialId}>
            <option value="">{d.noPo}</option>
            {pos.map((p) => (
              <option key={p.poNumber} value={p.poNumber}>
                {d.poOption(p.poNumber, p.supplierCode, fmt.dec(p.remaining, 3))}
              </option>
            ))}
            </Select>
          )}
        </Field>
        <Field label={d.supplier}>
          {(c) => (
            <Select {...c} value={supplierId} onChange={(e) => setSupplierId(e.target.value)} disabled={poLocksSupplier}>
            <option value="">{d.chooseSupplier}</option>
            {suppliers.map((s) => (
              <option key={s.supplierId} value={s.supplierId}>
                {s.supplierCode} · {supplierLabelText({ name: s.supplierName, shortName: s.shortName })}
              </option>
            ))}
            </Select>
          )}
        </Field>
        <Field label={d.note}>
          {(c) => <Input {...c} value={note} maxLength={250} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.common.cancel}</Button>
          <Button type="submit" variant="primary">{d.submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}
