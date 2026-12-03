// Hộp thoại Khóa hàng và Mở khóa (F06). Kiểm nhẹ ở giao diện cho tiện; luật thật (BR-28, BR-28a) do server kiểm và lỗi 400 / 403 / 409
// của server hiện nguyên văn (chỉ số kg tối đa còn khóa được được định dạng lại như bảng). Form có noValidate: ô bắt buộc bỏ trống báo lỗi
// bằng chữ của ứng dụng (VI/EN) dưới ô và focus vào ô lỗi đầu tiên, không dùng thông báo native của trình duyệt.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ApiError , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { listCatalogOptions, listFactoryOptions, type Factory, type FactoryMaterial } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import type { Formatters } from '../i18n/format';
import { listSnapshotDates } from '../position/positionApi';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR } from '../ui/styles';
import { createBlock, releaseBlock, type Block } from './blocksApi';
import { formatBlockServerMessage, keepFieldError, validateCreateBlock, validateReleaseBlock, type BlockField, type BlockFieldError } from './blockValidation';
import { Button } from '../ui/Button';
import { Field, Input, Select, Textarea } from '../ui/Field';
import { DateInput } from '../ui/DateInput';

function errorText(err: unknown, fallback: string, fmt: Formatters): string | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null; // AuthProvider đưa về trang đăng nhập
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    const text = details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
    return formatBlockServerMessage(text, fmt);
  }
  return fallback;
}

/** Sau khi lỗi theo ô hiện ra, đưa focus vào ô lỗi (aria-invalid) đầu tiên của form. */
function useFocusFirstInvalid(error: BlockFieldError | null) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (error) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [error]);
  return form;
}

/** Cặp cố định khi mở từ chi tiết cặp (AC-LOC-02.6): điền sẵn, không đổi được. */
export interface FixedBlockPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

export function CreateBlockDialog({ onClose, onSaved, pair, defaultStartDate }: { onClose(): void; onSaved(block: Block): void; pair?: FixedBlockPair; /** Ngày khóa mặc định (ngày chốt đang xem); không truyền thì lấy ngày chốt mới nhất. */ defaultStartDate?: string }) {
  const { t, fmt } = useI18n();
  const [factories, setFactories] = useState<Factory[]>([]);
  const [materials, setMaterials] = useState<FactoryMaterial[]>([]);
  const [factoryId, setFactoryId] = useState(pair ? String(pair.factoryId) : '');
  const [materialId, setMaterialId] = useState(pair ? String(pair.materialId) : '');
  const [kg, setKg] = useState('');
  const [reason, setReason] = useState('');
  const [startDate, setStartDate] = useState(defaultStartDate ?? '');
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<BlockFieldError | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useFocusFirstInvalid(fieldError);
  const fieldErr = (name: BlockField) => (fieldError?.field === name ? fieldError.text : null);

  // Ô đã sửa đúng thì xóa lỗi của ô đó ngay, không đợi bấm Khóa hàng lần nữa.
  useEffect(() => {
    setFieldError((cur) => keepFieldError(cur, validateCreateBlock({ factoryId, materialId, kg, startDate }, t.blocks)));
  }, [factoryId, materialId, kg, startDate, t]);

  useEffect(() => {
    if (!pair) listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    // Ngày bắt đầu mặc định = ngày chốt đang xem (từ chi tiết cặp) hoặc ngày chốt mới nhất (đặc tả 5.6).
    if (!defaultStartDate) listSnapshotDates().then((d) => setStartDate((cur) => cur || d[0] || '')).catch(() => undefined);
  }, [pair, defaultStartDate]);

  useEffect(() => {
    if (pair) return; // cặp cố định: không có ô chọn nên không cần tải danh sách NL
    setMaterialId('');
    setMaterials([]);
    if (!factoryId) return;
    const controller = new AbortController();
    listCatalogOptions('/factory-materials', `factoryId=${factoryId}&pageSize=all&sort=materialCode`, controller.signal)
      .then((res) => setMaterials(res.data.filter((m) => m.isActive)))
      .catch(() => undefined);
    return () => controller.abort();
  }, [factoryId, pair]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const invalid = validateCreateBlock({ factoryId, materialId, kg, startDate }, t.blocks);
    setFieldError(invalid);
    if (invalid) return;
    const blockedKg = Number(kg);
    setBusy(true);
    try {
      onSaved(await createBlock({ factoryId: Number(factoryId), materialId: Number(materialId), blockedKg, reason: reason.trim() || null, startDate }));
    } catch (err) {
      setError(errorText(err, t.blocks.create.failed, fmt));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.blocks.create.title} onClose={onClose} wide>
      <form ref={form} noValidate className="flex flex-col gap-3" onSubmit={submit}>
        {pair ? (
          <>
            <Field label={t.blocks.create.factory}>{(c) => <Input {...c} readOnly value={pair.factoryCode} />}</Field>
            <Field label={t.blocks.create.material}>{(c) => <Input {...c} readOnly value={`${pair.materialCode} — ${pair.materialName}`} />}</Field>
          </>
        ) : (
          <>
            <Field label={t.blocks.create.factory} error={fieldErr('factoryId')}>
              {(c) => (
                <Select {...c} value={factoryId} onChange={(e) => setFactoryId(e.target.value)}>
                  <option value="">{t.blocks.create.pickFactory}</option>
                  {factories.map((f) => (
                    <option key={f.factoryId} value={f.factoryId}>
                      {f.factoryCode}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t.blocks.create.material} error={fieldErr('materialId')}>
              {(c) => (
                <Select {...c} value={materialId} onChange={(e) => setMaterialId(e.target.value)} disabled={!factoryId}>
                  <option value="">{t.blocks.create.pickMaterial}</option>
                  {materials.map((m) => (
                    <option key={m.materialId} value={m.materialId}>
                      {m.materialCode} — {m.materialName}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </>
        )}
        <Field label={t.blocks.create.kg} error={fieldErr('kg')}>
          {(c) => <Input {...c} type="number" min={1} step={1} inputMode="numeric" value={kg} onChange={(e) => setKg(e.target.value)} />}
        </Field>
        <Field label={t.blocks.create.reason}>
          {(c) => <Textarea {...c} rows={2} maxLength={250} value={reason} onChange={(e) => setReason(e.target.value)} />}
        </Field>
        <Field label={t.blocks.create.startDate} error={fieldErr('startDate')}>
          {(c) => <DateInput {...c} value={startDate} onChange={(value) => setStartDate(value)} />}
        </Field>
        <p className="text-xs text-fg-muted">{t.blocks.create.hint}</p>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {localizeApiMessage(error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.blocks.create.cancel}</Button>
          <Button type="submit" variant="primary" loading={busy}>{busy ? t.blocks.create.busy : t.blocks.create.submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Phần của lệnh khóa mà hộp thoại cần: dùng được cả với dòng của trang Tồn bị khóa lẫn dòng trong chi tiết cặp (AC-LOC-02.7). */
export type ReleasableBlock = Pick<Block, 'blockId' | 'factoryCode' | 'materialCode' | 'materialName' | 'blockedKg' | 'startDate'>;

export function ReleaseBlockDialog({ block, onClose, onSaved }: { block: ReleasableBlock; onClose(): void; onSaved(block: Block): void }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const [endDate, setEndDate] = useState(block.startDate);
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<BlockFieldError | null>(null);
  const [busy, setBusy] = useState(false);
  const form = useFocusFirstInvalid(fieldError);

  useEffect(() => {
    setFieldError((cur) => keepFieldError(cur, validateReleaseBlock({ endDate }, block.startDate, t.blocks)));
  }, [endDate, block.startDate, t]);

  useEffect(() => {
    // Ngày kết thúc mặc định = ngày chốt mới nhất nếu không trước ngày bắt đầu.
    listSnapshotDates()
      .then((d) => setEndDate((cur) => (d[0] && d[0] >= block.startDate && cur === block.startDate ? d[0] : cur)))
      .catch(() => undefined);
  }, [block.startDate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const invalid = validateReleaseBlock({ endDate }, block.startDate, t.blocks);
    setFieldError(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      onSaved(await releaseBlock(block.blockId, endDate, note.trim() || null));
    } catch (err) {
      setError(errorText(err, t.blocks.release.failed, fmt));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={t.blocks.release.title} onClose={onClose}>
      <form ref={form} noValidate className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          {t.blocks.release.summary(block.factoryCode, block.materialCode, block.materialName, fmt.dec(block.blockedKg, 3), fmt.date(block.startDate, user?.timeZone ?? ''))}
        </p>
        <Field label={t.blocks.release.endDate} error={fieldError?.field === 'endDate' ? fieldError.text : null}>
          {(c) => <DateInput {...c} min={block.startDate} value={endDate} onChange={(value) => setEndDate(value)} />}
        </Field>
        <Field label={t.blocks.release.note}>
          {(c) => <Textarea {...c} rows={2} maxLength={250} value={note} onChange={(e) => setNote(e.target.value)} />}
        </Field>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {localizeApiMessage(error)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.blocks.release.cancel}</Button>
          <Button type="submit" variant="primary" loading={busy}>{busy ? t.blocks.release.busy : t.blocks.release.submit}</Button>
        </div>
      </form>
    </Dialog>
  );
}
