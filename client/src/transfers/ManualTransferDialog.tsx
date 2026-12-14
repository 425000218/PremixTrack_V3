// Hộp thoại Chuyển hàng từ chi tiết cặp (F09, US-SUP-15; BR-71 → BR-73). Ba bước: nhập, xem lại, và cảnh báo khi server báo nhà máy cho xuống dưới mức giữ.
// Mọi số (trần, dư, mức giữ, còn lại) do server trả; giao diện không tính và không tự quyết điều kiện xác nhận (G3, AC-SUP-15.24): bước cảnh báo chỉ mở khi server
// trả 400 có `confirmBelowWarning`. Lỗi cất theo loại rồi dịch lúc vẽ để đổi VI/EN vẫn đúng; dữ liệu đã nhập được giữ khi có lỗi.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Dialog } from '../ui/Dialog';
import { Field, Input, Select } from '../ui/Field';
import { ALERT_ERROR, ALERT_INFO, ALERT_WARN, FOCUS_RING } from '../ui/styles';
import { createManualTransferRequest, getManualTransferOptions, type ManualDirection, type ManualTransferOptions, type TransferRequest } from './transferRequestApi';
import { classifyManualFailure, manualBlock, manualPreviewKey, manualRoute, manualTrackingHint, parseNeedByDate, parseRequestedKg, type ManualFailure, type ManualWarning } from './transferRequestLogic';
import { HelpToggle } from '../ui/help/HelpToggle';
import { DateInput } from '../ui/DateInput';
import { ManualTransferPreviewPanel } from './ManualTransferPreviewPanel';

export interface ManualTransferPair {
  factoryId: number;
  factoryCode: string;
  materialId: number;
  materialCode: string;
  materialName: string;
}

type Step = 'form' | 'review' | 'warning';
const RADIO_CARD = 'flex min-h-11 cursor-pointer items-start gap-2 rounded-control border border-line-strong bg-surface p-2 text-sm hover:border-primary/60 has-[:checked]:border-primary has-[:checked]:bg-primary-tint has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary';

export function ManualTransferDialog({ pair, onClose, onCreated }: { pair: ManualTransferPair; onClose(): void; onCreated(request: TransferRequest): void }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const m = t.transferRequests.manual;
  const [options, setOptions] = useState<ManualTransferOptions | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [step, setStep] = useState<Step>('form');
  const [direction, setDirection] = useState<ManualDirection>('OUT');
  const [partnerId, setPartnerId] = useState('');
  const [kgText, setKgText] = useState('');
  const [dateText, setDateText] = useState('');
  const [failure, setFailure] = useState<ManualFailure | null>(null);
  const [warning, setWarning] = useState<ManualWarning | null>(null);
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const sending = useRef(false); // chống bấm hai lần trước khi nút kịp khóa

  useEffect(() => {
    const controller = new AbortController();
    setLoadFailed(false);
    getManualTransferOptions({ factoryId: pair.factoryId, materialId: pair.materialId }, controller.signal)
      .then((data) => {
        setOptions(data);
        setDateText((d) => d || data.needByDate); // tải lại sau 409: giữ ngày người dùng đã chọn
      })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [pair.factoryId, pair.materialId, reloadKey]);

  const date = (value: string) => fmt.date(value, user?.timeZone ?? 'UTC');
  const kgOf = (value: number) => m.kgValue(fmt.dec(value));
  const reload = () => {
    setFailure(null);
    setOptions(null);
    setReloadKey((k) => k + 1);
  };

  if (!options) {
    return (
      <Dialog title={m.title} onClose={onClose} wide>
        {loadFailed ? (
          <div className="flex flex-col gap-3">
            <p role="alert" className={ALERT_ERROR}>
              {m.loadError}
            </p>
            <div className="flex justify-end gap-2">
              <Button onClick={onClose}>{m.cancel}</Button>
              <Button variant="primary" onClick={reload}>
                {m.reload}
              </Button>
            </div>
          </div>
        ) : (
          <p role="status" className="text-sm text-fg-muted">
            {m.loading}
          </p>
        )}
      </Dialog>
    );
  }

  const route = manualRoute(options, direction, partnerId);
  const block = manualBlock(options, direction);
  const trackingHint = manualTrackingHint(user, direction, block);
  const kg = parseRequestedKg(kgText);
  const needBy = parseNeedByDate(dateText);
  const kgError = kgText.trim() !== '' && kg === null ? m.kgInvalid : null;
  const dateError = needBy === undefined ? m.dateInvalid : null;
  const routeOk = route !== null && route.donor.capKg > 0;
  const formOk = block === null && routeOk && kg !== null && needBy !== undefined;
  const material = `${pair.materialCode} — ${pair.materialName}`;
  const safeClose = busy ? () => undefined : onClose;

  function changeDirection(next: ManualDirection) {
    setDirection(next);
    setPartnerId('');
    setFailure(null);
  }

  async function send(confirmed: boolean) {
    if (sending.current || !route || kg === null || needBy === undefined) return;
    sending.current = true;
    setBusy(true);
    setFailure(null);
    try {
      onCreated(
        await createManualTransferRequest({
          factoryId: pair.factoryId,
          partnerFactoryId: Number(partnerId),
          direction,
          materialId: pair.materialId,
          requestedQtyKg: kg,
          needByDate: needBy,
          ...(confirmed ? { confirmBelowWarning: true } : {}),
        }),
      );
    } catch (err) {
      const f = classifyManualFailure(err);
      if (f.kind === 'warning') {
        setWarning(f.warning);
        setUnderstood(false);
        setStep('warning');
      } else if (f.kind !== 'session') {
        setFailure(f);
        if (f.kind === 'overCap' || f.kind === 'conflict') setStep('form'); // cần sửa số hoặc tải lại số liệu ở bước nhập
      }
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  const failureBox = failure && failure.kind !== 'warning' && failure.kind !== 'session' && (
    <div role="alert" className={`${ALERT_ERROR} flex flex-col items-start gap-2 [overflow-wrap:anywhere]`}>
      <p>{failure.kind === 'overCap' ? m.overCap(fmt.dec(failure.maxKg)) : failure.kind === 'conflict' ? m.conflict : failure.kind === 'network' ? m.network : (failure.message ?? m.error)}</p>
      {failure.kind === 'conflict' && (
        <Button size="sm" onClick={reload}>
          {m.reload}
        </Button>
      )}
    </div>
  );

  if (step === 'warning' && warning && route) {
    return (
      <Dialog title={m.warningTitle} onClose={safeClose} wide>
        <div className="flex flex-col gap-3 text-sm">
          <p role="alert" className={`${ALERT_WARN} [overflow-wrap:anywhere]`}>
            {m.warningText(route.donor.factoryCode)}
          </p>
          <dl className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[
              [m.warningKg, warning.requestedKg],
              [m.warningRemaining, warning.remainingKg],
              [m.reserve, warning.reserveKg],
            ].map(([label, value]) => (
              <div key={label as string} className="flex items-baseline justify-between gap-2 rounded-control border border-line p-2 sm:flex-col sm:justify-start sm:gap-0.5">
                <dt className="text-xs text-fg-muted">{label}</dt>
                <dd className="font-semibold tabular-nums">{kgOf(value as number)}</dd>
              </div>
            ))}
          </dl>
          <label className="flex cursor-pointer items-start gap-2 py-1">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-primary" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} autoFocus />
            <span>{m.warningCheck}</span>
          </label>
          {failureBox}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              disabled={busy}
              onClick={() => {
                setFailure(null);
                setStep('form');
              }}
            >
              {m.back}
            </Button>
            <Button variant="danger" loading={busy} disabled={!understood} onClick={() => send(true)}>
              {busy ? m.sending : m.warningSend}
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  if (step === 'review' && route && kg !== null && needBy !== undefined) {
    const preview = { factoryId: pair.factoryId, partnerFactoryId: Number(partnerId), direction, materialId: pair.materialId, requestedQtyKg: kg };
    return (
      <Dialog title={m.reviewTitle} onClose={safeClose} wide>
        <div className="flex flex-col gap-3 text-sm">
          <p className="[overflow-wrap:anywhere]">{m.summary(route.donor.factoryCode, route.receiver.factoryCode, material, fmt.int(kg), needBy ? date(needBy) : date(options.needByDate))}</p>
          <ManualTransferPreviewPanel key={manualPreviewKey(preview)} params={preview} />
          <p className="text-xs text-fg-muted">{m.note}</p>
          {failureBox}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              disabled={busy}
              onClick={() => {
                setFailure(null);
                setStep('form');
              }}
            >
              {m.back}
            </Button>
            <Button variant="primary" loading={busy} onClick={() => send(false)} autoFocus>
              {busy ? m.sending : m.send}
            </Button>
          </div>
        </div>
      </Dialog>
    );
  }

  function next(e: FormEvent) {
    e.preventDefault();
    setFailure(null);
    if (formOk) setStep('review');
  }

  const trackingBody = trackingHint && (
    <>
      {m.trackingHint}{' '}
      {trackingHint.linkTo && (
        <Link to={trackingHint.linkTo} onClick={onClose} className={`rounded font-medium text-primary hover:underline ${FOCUS_RING}`}>
          {m.trackingLink}
        </Link>
      )}
    </>
  );

  return (
    <Dialog title={m.title} onClose={onClose} wide>
      <form className="flex flex-col gap-3" onSubmit={next} noValidate>
        <p className="text-sm font-medium [overflow-wrap:anywhere]">{material}</p>
        <fieldset className="flex min-w-0 flex-col gap-1 text-sm">
          <legend className="mb-1 font-medium">{m.direction}</legend>
          <div className="grid grid-cols-2 gap-2">
            {(['OUT', 'IN'] as const).map((value) => (
              <label key={value} className={RADIO_CARD}>
                <input type="radio" name="manual-direction" className="mt-0.5 size-4 shrink-0 accent-primary" checked={direction === value} onChange={() => changeDirection(value)} />
                <span className="flex min-w-0 flex-col">
                  <span className="font-medium">{value === 'OUT' ? m.out : m.in}</span>
                  <span className="text-xs text-fg-muted">{value === 'OUT' ? m.outHint(pair.factoryCode) : m.inHint(pair.factoryCode)}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {block ? (
          <p role="status" className={ALERT_INFO}>
            {block.kind === 'NO_PARTNER' ? m.noPartner : block.factoryCode ? m.zeroCap(block.factoryCode) : m.zeroCapAll}
          </p>
        ) : (
          <Field label={direction === 'OUT' ? m.partnerOut : m.partnerIn}>
            {(c) => (
              <Select
                {...c}
                value={partnerId}
                onChange={(e) => {
                  setPartnerId(e.target.value);
                  setFailure(null);
                }}
              >
                <option value="">{m.choosePartner}</option>
                {options.partners.map((f) => {
                  const closed = direction === 'IN' && f.capKg === 0; // AC-SUP-15.11: vẫn hiện kèm số 0 nhưng không chọn được
                  // AC-SUP-15.26: chiều Chuyển đi, nhà máy nhận chưa có tồn vẫn chọn được, chỉ gắn nhãn theo cờ server trả (G3)
                  const name = f.factoryName ? `${f.factoryCode} — ${f.factoryName}` : f.factoryCode;
                  return (
                    <option key={f.factoryId} value={f.factoryId} disabled={closed}>
                      {direction === 'IN' ? `${name} · ${m.partnerCap(fmt.int(f.capKg))}` : f.noStock ? `${name} · ${m.partnerNoStock}` : name}
                    </option>
                  );
                })}
              </Select>
            )}
          </Field>
        )}

        {/* Không có nhà máy còn lại thì câu chỉ đường là lối ra của trạng thái rỗng: luôn hiện. Còn lại ẩn sau nút "Giải thích" (AC-ALL-07.22). */}
        {trackingBody &&
          (block?.kind === 'NO_PARTNER' ? <p className="text-xs text-fg-muted">{trackingBody}</p> : <HelpToggle topic="transfer.tracking" lines={[trackingBody]} />)}

        <dl className="grid grid-cols-1 gap-x-3 gap-y-1 rounded-control border border-line p-2 text-sm sm:grid-cols-2">
          <div className="flex items-baseline justify-between gap-2 sm:col-span-2">
            <dt className="text-xs text-fg-muted">{m.snapshot}</dt>
            <dd className="font-medium tabular-nums">{date(options.snapshotDate)}</dd>
          </div>
          {route && (
            <>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-xs text-fg-muted">{m.cap}</dt>
                <dd className="font-semibold tabular-nums">{kgOf(route.donor.capKg)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-xs text-fg-muted">{m.reserve}</dt>
                <dd className="font-medium tabular-nums">{kgOf(route.donor.warningReserveKg)}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2 sm:col-span-2">
                <dt className="text-xs text-fg-muted">{m.route}</dt>
                <dd className="font-medium">
                  {route.donor.factoryCode} → {route.receiver.factoryCode}
                </dd>
              </div>
            </>
          )}
        </dl>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={m.kg} error={kgError} hint={kgError ? undefined : route ? m.kgHint(fmt.int(route.donor.capKg)) : undefined}>
            {(c) => (
              <Input
                {...c}
                inputMode="numeric"
                value={kgText}
                disabled={block !== null}
                autoFocus={failure?.kind === 'overCap'}
                onChange={(e) => {
                  setKgText(e.target.value);
                  setFailure(null);
                }}
              />
            )}
          </Field>
          <Field label={m.needBy} error={dateError}>
            {(c) => <DateInput {...c} value={dateText} disabled={block !== null} onChange={(value) => setDateText(value)} />}
          </Field>
        </div>

        {failureBox}
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={onClose}>{m.cancel}</Button>
          <Button type="submit" variant="primary" disabled={!formOk}>
            {m.next}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
