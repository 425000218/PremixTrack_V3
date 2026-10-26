// Hộp thoại Khóa hàng và Mở khóa (F06). Kiểm nhẹ ở giao diện cho tiện; luật thật (BR-28, BR-28a) do server kiểm và lỗi 400 / 403 / 409
// của server hiện nguyên văn (kể cả số kg tối đa còn khóa được).
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError } from '../api/client';
import { listCatalog, listFactoryOptions, type Factory, type FactoryMaterial } from '../catalog/catalogApi';
import { listSnapshotDates } from '../position/positionApi';
import { Dialog } from '../ui/Dialog';
import { BUTTON, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { createBlock, releaseBlock, type Block } from './blocksApi';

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

export function CreateBlockDialog({ onClose, onSaved }: { onClose(): void; onSaved(block: Block): void }) {
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<FactoryMaterial[]>([]);
  const [factoryId, setFactoryId] = useState('');
  const [materialId, setMaterialId] = useState('');
  const [kg, setKg] = useState('');
  const [reason, setReason] = useState('');
  const [startDate, setStartDate] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    // Ngày bắt đầu mặc định = ngày chốt mới nhất (đặc tả 5.6).
    listSnapshotDates().then((d) => setStartDate((cur) => cur || d[0] || '')).catch(() => undefined);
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

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const blockedKg = Number(kg);
    if (!factoryId || !materialId) return setError('Chọn nhà máy và nguyên liệu');
    if (!Number.isInteger(blockedKg) || blockedKg <= 0) return setError('Số kg phải là số nguyên lớn hơn 0');
    if (!startDate) return setError('Chọn ngày bắt đầu');
    setBusy(true);
    try {
      onSaved(await createBlock({ factoryId: Number(factoryId), materialId: Number(materialId), blockedKg, reason: reason.trim() || null, startDate }));
    } catch (err) {
      setError(errorText(err, 'Không khóa được'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Khóa hàng" onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <Field label="Nhà máy">
          <select className={INPUT} value={factoryId} onChange={(e) => setFactoryId(e.target.value)} required>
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
            {materials.map((m) => (
              <option key={m.materialId} value={m.materialId}>
                {m.materialCode} — {m.materialName}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Số kg khóa">
          <input className={INPUT} type="number" min={1} step={1} inputMode="numeric" value={kg} onChange={(e) => setKg(e.target.value)} required />
        </Field>
        <Field label="Lý do (tối đa 250 ký tự)">
          <textarea className={INPUT} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <Field label="Ngày bắt đầu">
          <input className={INPUT} type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </Field>
        <p className="text-xs text-slate-600 dark:text-slate-400">Tổng số kg đang khóa của cặp cộng lệnh này không được vượt tồn thực tế (SOH) ở ngày chốt mới nhất.</p>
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
            {busy ? 'Đang khóa…' : 'Khóa hàng'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

export function ReleaseBlockDialog({ block, onClose, onSaved }: { block: Block; onClose(): void; onSaved(block: Block): void }) {
  const [endDate, setEndDate] = useState(block.startDate);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // Ngày kết thúc mặc định = ngày chốt mới nhất nếu không trước ngày bắt đầu.
    listSnapshotDates()
      .then((d) => setEndDate((cur) => (d[0] && d[0] >= block.startDate && cur === block.startDate ? d[0] : cur)))
      .catch(() => undefined);
  }, [block.startDate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!endDate) return setError('Chọn ngày kết thúc');
    if (endDate < block.startDate) return setError('Ngày kết thúc phải từ ngày bắt đầu trở đi');
    setBusy(true);
    try {
      onSaved(await releaseBlock(block.blockId, endDate, note.trim() || null));
    } catch (err) {
      setError(errorText(err, 'Không mở khóa được'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title="Mở khóa" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          {block.factoryCode} · {block.materialCode} — {block.materialName}: <strong>{block.blockedKg.toLocaleString('en-US')} kg</strong>, khóa từ {block.startDate}.
        </p>
        <Field label="Ngày kết thúc">
          <input className={INPUT} type="date" min={block.startDate} value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
        </Field>
        <Field label="Ghi chú (kiểm định đạt…)">
          <textarea className={INPUT} rows={2} maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} />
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
            {busy ? 'Đang mở…' : 'Mở khóa'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
