// Mục "ERP" trong khung chi tiết đề nghị mua (AC-SUP-07.25, .26): hỏi server trạng thái phía ERP (server tra ERP với timeout ngắn) và nút
// "Gửi ERP" (gửi lại, ERP không tạo trùng) khi ERP chưa có đề nghị. Nút chỉ hiện với purchase-request.create và đề nghị đang SENT; server vẫn
// kiểm lại quyền, phạm vi, trạng thái. "Có PO" chỉ để biết: đề nghị trong V3 vẫn chuyển MATCHED qua khớp PO như cũ (BR-27b).
import { useEffect, useState } from 'react';
import { useI18n, type Messages } from '../i18n';
import { Button } from '../ui/Button';
import { heldError, type Held } from './heldMessage';
import {
  getErpStatus,
  isErpSent,
  sendToErp,
  type ErpSendResult,
  type ErpStatusView,
  type PurchaseRequest,
} from './purchaseRequestApi';

/** Chữ theo mã lỗi ERP (dịch ở client theo `code`; server chỉ trả tiếng Việt). */
export function erpErrorText(t: Messages, code: string | null): string {
  const errors = t.purchaseRequests.erp.errors;
  return (code !== null ? errors[code] : undefined) ?? errors.other;
}

/** Một dòng kết quả gửi ERP cho người dùng. */
export function erpResultText(t: Messages, r: ErpSendResult): string {
  const e = t.purchaseRequests.erp;
  return r.outcome === 'SENT' || r.outcome === 'REPLAY' ? e.outcome[r.outcome] : erpErrorText(t, r.code);
}

export function ErpStatusSection({ request, canSend }: { request: PurchaseRequest; canSend: boolean }) {
  const { t } = useI18n();
  const e = t.purchaseRequests.erp;
  const [status, setStatus] = useState<ErpStatusView | null>(null);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ErpSendResult | null>(null);
  const [error, setError] = useState<Held | null>(null);

  useEffect(() => {
    const ctrl = new AbortController();
    setStatus(null);
    getErpStatus(request.requestId, ctrl.signal)
      .then(setStatus)
      .catch(() => {
        if (!ctrl.signal.aborted)
          setStatus({
            state: 'UNKNOWN',
            poNo: null,
            receivedAt: null,
            correlationId: null,
          });
      });
    return () => ctrl.abort();
  }, [request.requestId, reload]);

  async function send() {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      setResult(await sendToErp(request.requestId));
      setReload((k) => k + 1);
    } catch (err) {
      setError(heldError(err, (m) => m.purchaseRequests.erp.errors.other));
    } finally {
      setBusy(false);
    }
  }

  const stateText =
    status === null
      ? e.loading
      : status.state === 'PO_CREATED'
        ? e.state.PO_CREATED(status.poNo)
        : e.state[status.state];
  const showSend =
    canSend &&
    request.requestStatus === 'SENT' &&
    status !== null &&
    (status.state === 'NOT_FOUND' || status.state === 'UNKNOWN');

  return (
    <section
      className="flex flex-col gap-2 rounded-card border border-line p-3"
      aria-labelledby="pr-erp-title"
      data-testid="pr-erp"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="pr-erp-title" className="text-xs text-fg-muted">
          {e.title}
        </h3>
        {showSend && (
          <Button onClick={send} loading={busy} data-testid="pr-erp-send">
            {busy ? e.sending : e.send}
          </Button>
        )}
      </div>
      <p className="text-sm" role="status" data-testid="pr-erp-state">
        {stateText}
      </p>
      {status?.state === 'PO_CREATED' && <p className="text-xs text-fg-muted">{e.poHint}</p>}
      {result && (
        <p
          className={`text-sm ${isErpSent(result) ? 'text-success' : 'text-danger'}`}
          role="alert"
          data-testid="pr-erp-result"
        >
          {erpResultText(t, result)}
        </p>
      )}
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error.msg(t)}
        </p>
      )}
      {(result?.correlationId ?? status?.correlationId) && (
        <p className="break-all font-mono text-xs text-fg-muted">
          {e.correlation((result?.correlationId ?? status?.correlationId) as string)}
        </p>
      )}
    </section>
  );
}
