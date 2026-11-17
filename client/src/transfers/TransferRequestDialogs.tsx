// Hộp thoại của Đề nghị điều chuyển (F09, US-SUP-13): tạo (hai bước: nhập, rồi hộp xác nhận tóm tắt trước khi gọi API, AC-SUP-13.3) và đổi trạng thái
// (AC-SUP-13.8). Giao diện chỉ kiểm nhẹ (kg nguyên > 0, ngày đúng dạng, MATCHED cần số TO); luật thật (kg ≤ dư, ngày cần ≥ hôm nay, trạng thái cuối,
// TO đã gắn) do server kiểm và lỗi 400 / 403 / 409 hiện nguyên văn (kèm số kg tối đa khi vượt dư, AC-SUP-13.4). Chữ qua t, số qua fmt (US-ALL-04).
import { useState, type FormEvent } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { held, heldError, type Held } from '../purchase-requests/heldMessage';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input } from '../ui/Field';
import { ALERT_ERROR, ALERT_WARN } from '../ui/styles';
import { changeTransferRequestStatus, createTransferRequest, type TransferRequest, type TransferSource, type TransferTargetStatus } from './transferRequestApi';
import { parseNeedByDate, parseRequestedKg } from './transferRequestLogic';

export interface CreatePair {
  toFactoryCode: string;
  materialCode: string;
  materialName: string;
}

/** Hộp tạo đề nghị từ một dòng "Nguồn điều chuyển": nhà máy cho, nhận chỉ đọc; số kg và ngày cần mặc định do server trả. */
export function CreateTransferRequestDialog({ source, pair, onClose, onCreated }: { source: TransferSource; pair: CreatePair; onClose(): void; onCreated(request: TransferRequest): void }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const c = t.transferRequests.create;
  const [step, setStep] = useState<'form' | 'confirm'>('form');
  const [kgText, setKgText] = useState(String(source.suggestedKg));
  const [dateText, setDateText] = useState(source.needByDate);
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);
  const kg = parseRequestedKg(kgText);
  const needBy = parseNeedByDate(dateText);
  const kgError = kgText.trim() !== '' && kg === null ? c.kgInvalid : null;
  const dateError = needBy === undefined ? c.dateInvalid : null;
  const formOk = kg !== null && needBy !== undefined;

  function next(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (formOk) setStep('confirm');
  }

  async function confirm() {
    if (kg === null || needBy === undefined) return;
    setError(null);
    setBusy(true);
    try {
      const created = await createTransferRequest({ fromFactoryId: source.fromFactoryId, toFactoryId: source.toFactoryId, materialId: source.materialId, requestedQtyKg: kg, needByDate: needBy });
      onCreated(created);
    } catch (err) {
      setError(heldError(err, (m) => m.transferRequests.create.error));
      setStep('form'); // lỗi 400 (vượt dư, ngày cần) hiện cạnh ô để sửa rồi xác nhận lại
    } finally {
      setBusy(false);
    }
  }

  const errorBox = error && (
    <p role="alert" className={ALERT_ERROR}>
      {error.msg(t)}
    </p>
  );

  if (step === 'confirm' && kg !== null && needBy !== undefined) {
    return (
      <Dialog title={c.confirmTitle} onClose={busy ? () => undefined : onClose} wide>
        <div className="flex flex-col gap-3 text-sm">
          <p>{c.summary(source.fromFactoryCode, pair.toFactoryCode, `${pair.materialCode} — ${pair.materialName}`, fmt.int(kg), needBy ? fmt.date(needBy, user?.timeZone ?? 'UTC') : c.summaryDefaultDate)}</p>
          <p className="text-xs text-fg-muted">{c.note}</p>
          {errorBox}
          <div className="flex justify-end gap-2">
            <Button onClick={() => setStep('form')} disabled={busy}>
              {c.back}
            </Button>
            <Button variant="primary" loading={busy} onClick={confirm}>
              {busy ? c.creating : c.confirm}
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog title={c.title} onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={next} noValidate>
        <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-fg-muted">{c.from}</dt>
            <dd className="font-medium">{source.fromFactoryName ? `${source.fromFactoryCode} — ${source.fromFactoryName}` : source.fromFactoryCode}</dd>
          </div>
          <div>
            <dt className="text-xs text-fg-muted">{c.to}</dt>
            <dd className="font-medium">{pair.toFactoryCode}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-xs text-fg-muted">{c.material}</dt>
            <dd className="font-medium">
              {pair.materialCode} — {pair.materialName}
            </dd>
          </div>
        </dl>
        <Field label={c.kg} error={kgError} hint={kgError ? undefined : c.kgHint(fmt.int(source.surplusKg))}>
          {(ctl) => <Input {...ctl} inputMode="numeric" value={kgText} onChange={(e) => setKgText(e.target.value)} autoFocus />}
        </Field>
        <Field label={c.needBy} error={dateError} hint={dateError ? undefined : c.needByHint}>
          {(ctl) => <Input {...ctl} type="date" value={dateText} onChange={(e) => setDateText(e.target.value)} />}
        </Field>
        {errorBox}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{c.cancel}</Button>
          <Button type="submit" variant="primary" disabled={!formOk}>
            {c.next}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

const TARGETS: TransferTargetStatus[] = ['MATCHED', 'EXPIRED', 'CANCELLED'];

/** Hộp đổi trạng thái đề nghị SENT: MATCHED cần số TO, hủy phải xác nhận (BR-63, BR-65). */
export function ChangeTransferStatusDialog({ request, onClose, onSaved }: { request: TransferRequest; onClose(): void; onSaved(request: TransferRequest): void }) {
  const { t, fmt } = useI18n();
  const d = t.transferRequests.dialog;
  const [status, setStatus] = useState<TransferTargetStatus>('EXPIRED');
  const [transferNumber, setTransferNumber] = useState('');
  const [error, setError] = useState<Held | null>(null);
  const [busy, setBusy] = useState(false);
  const label: Record<TransferTargetStatus, string> = { MATCHED: d.matchedLabel, EXPIRED: d.expiredLabel, CANCELLED: d.cancelledLabel };

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (status === 'MATCHED' && transferNumber.trim() === '') return setError(held((m) => m.transferRequests.dialog.toRequired));
    setBusy(true);
    try {
      onSaved(await changeTransferRequestStatus(request.transferRequestId, status, status === 'MATCHED' ? transferNumber.trim() : null));
    } catch (err) {
      setError(heldError(err, (m) => m.transferRequests.dialog.error));
    } finally {
      setBusy(false);
    }
  }

  const cancelling = status === 'CANCELLED';
  return (
    <Dialog title={d.title} onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          <strong>{request.requestCode}</strong> · {request.fromFactoryCode} → {request.toFactoryCode} · {request.materialCode} — {request.materialName}: <strong>{fmt.int(request.requestedQtyKg)} kg</strong>
        </p>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1">{d.moveTo}</legend>
          {TARGETS.map((a) => (
            <label key={a} className="flex items-center gap-2 max-md:min-h-10">
              <input
                type="radio"
                className="accent-primary"
                name="transfer-status"
                value={a}
                checked={status === a}
                onChange={() => {
                  setStatus(a);
                  setError(null); // lỗi của lựa chọn cũ (vd "cần nhập số TO") không còn đúng khi đã chọn trạng thái khác
                }}
              />
              {label[a]}
            </label>
          ))}
        </fieldset>
        {status === 'MATCHED' && <Field label={d.toLabel}>{(c) => (
              <Input
                {...c}
                value={transferNumber}
                maxLength={200}
                onChange={(e) => {
                  setTransferNumber(e.target.value);
                  setError(null);
                }}
                autoFocus
              />
            )}</Field>}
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
          <Button onClick={onClose}>{d.close}</Button>
          <Button type="submit" variant={cancelling ? 'danger' : 'primary'} loading={busy}>
            {busy ? d.saving : cancelling ? d.confirmCancel : d.save}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
