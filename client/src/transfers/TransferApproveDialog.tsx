// Hộp Đồng ý tạo TO (US-SUP-14, AC-SUP-14.2 → .4, .8 → .13, UF-18). Ngày điền sẵn do server tính (Q-117 e, G3); giao diện chỉ kiểm nhẹ, server kiểm lại (G9).
// Đang gửi ERP thì khóa nút và không cho đóng hộp để không bấm hai lần. Lỗi giữ hộp mở, nói rõ đề nghị còn đang gửi và cho bấm lại (BR-68).
import { useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { todayIn } from '../delivery-plans/planView';
import { useI18n } from '../i18n';
import type { Held } from '../purchase-requests/heldMessage';
import { transfersSearchPath } from '../position/pairLinks';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field } from '../ui/Field';
import { ALERT_ERROR, ALERT_INFO, ALERT_OK, ALERT_WARN, BUTTON, BUTTON_PRIMARY } from '../ui/styles';
import { approveTransferRequest, type ApprovedTransferRequest, type TransferRequest } from './transferRequestApi';
import { heldApproveError } from './transferRequestErrors';
import { checkShipDate, classifyActionFailure, wasSentToErp } from './transferRequestLogic';
import { DateInput } from '../ui/DateInput';

export function ApproveTransferDialog({ request: r, onClose, onApproved, onStale }: { request: TransferRequest; onClose(): void; onApproved(request: ApprovedTransferRequest): void; onStale(): void }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const a = t.transferRequests.approve;
  const timeZone = user?.timeZone ?? 'UTC';
  const today = todayIn(timeZone);
  const [dateText, setDateText] = useState(r.defaultPlannedShipDate ?? '');
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // chặn lần bấm thứ hai trước khi React kịp khóa nút
  const [error, setError] = useState<Held | null>(null);
  const [failed, setFailed] = useState(false);
  const [closedOut, setClosedOut] = useState<string | null | undefined>(undefined); // 409: đề nghị đã được xử lý; chuỗi là số TO đã có
  const [done, setDone] = useState<ApprovedTransferRequest | null>(null);
  const check = checkShipDate(dateText, today);
  const dateError = touched && !check.ok ? a[check.reason] : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setTouched(true);
    if (!check.ok || sending.current) return;
    sending.current = true;
    setBusy(true);
    setError(null);
    try {
      const approved = await approveTransferRequest(r.transferRequestId, check.date);
      setDone(approved);
      onApproved(approved);
    } catch (err) {
      setError(heldApproveError(err, (m) => m.transferRequests.approve.error));
      setFailed(true);
      if (err instanceof ApiError) {
        const f = classifyActionFailure(err);
        if (f.kind === 'conflict') setClosedOut(f.transferNumber);
        onStale(); // nhật ký và trạng thái đã đổi: danh sách phía sau tải lại
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  if (done?.matchedTransferNumber) {
    const to = done.matchedTransferNumber;
    return (
      <Dialog title={a.doneTitle} onClose={onClose} wide>
        <div className="flex flex-col gap-3 text-sm">
          <p role="status" className={`${ALERT_OK} [overflow-wrap:anywhere]`}>
            {a.done(to)}
          </p>
          {done.plannedShipDate && <p>{a.donePlanned(fmt.date(done.plannedShipDate, timeZone))}</p>}
          {done.plannedShipDateChanged && done.plannedShipDate && <p className={ALERT_WARN}>{a.dateChanged(fmt.date(done.plannedShipDate, timeZone), fmt.date(done.requestedPlannedShipDate, timeZone))}</p>}
          {done.idempotentReplay && <p className={ALERT_INFO}>{a.replay}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button onClick={onClose}>{a.close}</Button>
            <Link className={BUTTON} to={`/transfers/${encodeURIComponent(to)}`}>
              {a.openDetail}
            </Link>
            <Link className={BUTTON_PRIMARY} to={transfersSearchPath(to)}>
              {a.openList}
            </Link>
          </div>
        </div>
      </Dialog>
    );
  }

  const facts: [string, string][] = [
    [a.code, r.requestCode],
    [a.route, `${r.fromFactoryCode} → ${r.toFactoryCode}`],
    [a.kg, fmt.int(r.requestedQtyKg)],
    [a.needBy, fmt.date(r.needByDate, timeZone)],
  ];
  const finished = closedOut !== undefined;
  return (
    <Dialog title={a.title} onClose={busy ? () => undefined : onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-fg-muted">{label}</dt>
              <dd className="font-medium [overflow-wrap:anywhere]">{value}</dd>
            </div>
          ))}
          <div className="col-span-2 min-w-0">
            <dt className="text-xs text-fg-muted">{a.material}</dt>
            <dd className="font-medium [overflow-wrap:anywhere]">
              {r.materialCode} — {r.materialName}
            </dd>
          </div>
        </dl>
        {!finished && (
          <Field label={a.shipDate} error={dateError} hint={dateError ? undefined : a.shipHint}>
            {(ctl) => (
              <DateInput
                {...ctl}
                min={today}
                required
                disabled={busy}
                value={dateText}
                onChange={(value) => {
                  setDateText(value);
                  setTouched(true);
                }}
                autoFocus
              />
            )}
          </Field>
        )}
        {!finished && <p className="text-xs text-fg-muted">{a.receiveNote}</p>}
        {!finished && wasSentToErp(r) && r.plannedShipDate && <p className={ALERT_INFO}>{a.sentBefore(fmt.date(r.plannedShipDate, timeZone))}</p>}
        {busy && (
          <p role="status" className="text-sm text-fg-muted">
            {a.sending}
          </p>
        )}
        {error && (
          <p role="alert" className={`${ALERT_ERROR} [overflow-wrap:anywhere]`}>
            {error.msg(t)}
          </p>
        )}
        {closedOut && (
          <Link className={`${BUTTON} self-start`} to={transfersSearchPath(closedOut)}>
            {a.openList}
          </Link>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose} disabled={busy}>
            {a.close}
          </Button>
          {!finished && (
            <Button type="submit" variant="primary" loading={busy}>
              {busy ? a.sending : failed ? a.retry : a.submit}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
