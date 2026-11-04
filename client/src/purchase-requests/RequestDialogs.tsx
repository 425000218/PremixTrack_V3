// Hộp thoại đổi trạng thái đề nghị mua (F08, UF-08; BR-27, BR-27a). Giao diện chỉ kiểm nhẹ (MATCHED cần số PO); luật thật
// (chỉ đề nghị SENT đổi được, trạng thái cuối bất biến) do server kiểm và lỗi 400 / 403 / 409 hiện nguyên văn.
// Chữ qua t, số qua fmt (US-ALL-04); lỗi cất dạng hàm để đổi ngôn ngữ khi hộp thoại đang mở vẫn đúng (heldMessage.ts).
import { useState, type FormEvent } from 'react';
import { useI18n } from '../i18n';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, ALERT_WARN } from '../ui/styles';
import { held, heldError, type Held } from './heldMessage';
import { changeRequestStatus, type PurchaseRequest, type TargetStatus } from './purchaseRequestApi';
import { Button } from '../ui/Button';
import { Field, Input } from '../ui/Field';

const ACTIONS: TargetStatus[] = ['MATCHED', 'EXPIRED', 'CANCELLED'];

export function ChangeStatusDialog({ request, onClose, onSaved }: { request: PurchaseRequest; onClose(): void; onSaved(request: PurchaseRequest): void }) {
  const { t, fmt } = useI18n();
  const d = t.purchaseRequests.dialog;
  const [status, setStatus] = useState<TargetStatus>('MATCHED');
  const [poNumber, setPoNumber] = useState('');
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);
  const label: Record<TargetStatus, string> = { MATCHED: d.matchedLabel, EXPIRED: d.expiredLabel, CANCELLED: d.cancelledLabel };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (status === 'MATCHED' && poNumber.trim() === '') return setError(held((m) => m.purchaseRequests.dialog.poRequired));
    setBusy(true);
    try {
      onSaved(await changeRequestStatus(request.requestId, status, status === 'MATCHED' ? poNumber.trim() : null));
    } catch (err) {
      setError(heldError(err, (m) => m.purchaseRequests.statusChangeError));
    } finally {
      setBusy(false);
    }
  }

  const cancelling = status === 'CANCELLED';
  return (
    <Dialog title={d.title} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          <strong>{request.requestCode}</strong> · {request.factoryCode} · {request.materialCode} — {request.materialName}: <strong>{fmt.dec(request.requestedQtyKg, 3)} kg</strong>
        </p>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1">{t.purchaseRequests.moveTo}</legend>
          {ACTIONS.map((a) => (
            <label key={a} className="flex items-center gap-2 max-md:min-h-10">
              <input type="radio" className="accent-primary" name="status" value={a} checked={status === a} onChange={() => setStatus(a)} />
              {label[a]}
            </label>
          ))}
        </fieldset>
        {status === 'MATCHED' && (
          <Field label={d.poLabel}>
            {(c) => <Input {...c} value={poNumber} maxLength={30} onChange={(e) => setPoNumber(e.target.value)} autoFocus />}
          </Field>
        )}
        {cancelling && (
          <p role="alert" className={ALERT_WARN}>
            {d.cancelWarning(request.requestCode)}
          </p>
        )}
        <p className="text-xs text-fg-muted">{d.finalNote}</p>
        {error && (
          <p role="alert" className={ALERT_ERROR}>
            {error.msg(t)}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t.purchaseRequests.close}</Button>
          <Button type="submit" variant={cancelling ? 'danger' : 'primary'} loading={busy}>
            {busy ? t.purchaseRequests.saving : cancelling ? d.confirmCancel : t.purchaseRequests.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
