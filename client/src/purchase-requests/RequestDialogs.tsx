// Hộp thoại đổi trạng thái đề nghị mua (F08, UF-08; BR-27, BR-27a). Giao diện chỉ kiểm nhẹ (MATCHED cần số PO); luật thật
// (chỉ đề nghị SENT đổi được, trạng thái cuối bất biến) do server kiểm và lỗi 400 / 403 / 409 hiện nguyên văn.
import { useState, type FormEvent } from 'react';
import { ApiError } from '../api/client';
import { Dialog } from '../ui/Dialog';
import { BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { changeRequestStatus, type PurchaseRequest, type TargetStatus } from './purchaseRequestApi';

export function errorText(err: unknown, fallback: string): string | null {
  if (err instanceof ApiError) {
    if (err.status === 401) return null; // AuthProvider đưa về trang đăng nhập
    const details = err.details.map((d) => d.message).filter((m) => m !== err.message);
    return details.length > 0 ? `${err.message}: ${details.join('; ')}` : err.message;
  }
  return fallback;
}

const ACTIONS: { status: TargetStatus; label: string }[] = [
  { status: 'MATCHED', label: 'Đã có PO (MATCHED)' },
  { status: 'EXPIRED', label: 'Hết hạn (EXPIRED)' },
  { status: 'CANCELLED', label: 'Hủy (CANCELLED)' },
];

export function ChangeStatusDialog({ request, onClose, onSaved }: { request: PurchaseRequest; onClose(): void; onSaved(request: PurchaseRequest): void }) {
  const [status, setStatus] = useState<TargetStatus>('MATCHED');
  const [poNumber, setPoNumber] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (status === 'MATCHED' && poNumber.trim() === '') return setError('Nhập số PO khi chuyển sang MATCHED');
    setBusy(true);
    try {
      onSaved(await changeRequestStatus(request.requestId, status, status === 'MATCHED' ? poNumber.trim() : null));
    } catch (err) {
      setError(errorText(err, 'Không đổi được trạng thái'));
    } finally {
      setBusy(false);
    }
  }

  const cancelling = status === 'CANCELLED';
  return (
    <Dialog title="Đổi trạng thái đề nghị" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          <strong>{request.requestCode}</strong> · {request.factoryCode} · {request.materialCode} — {request.materialName}:{' '}
          <strong>{request.requestedQtyKg.toLocaleString('en-US')} kg</strong>
        </p>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1">Chuyển sang</legend>
          {ACTIONS.map((a) => (
            <label key={a.status} className="flex items-center gap-2">
              <input type="radio" name="status" value={a.status} checked={status === a.status} onChange={() => setStatus(a.status)} />
              {a.label}
            </label>
          ))}
        </fieldset>
        {status === 'MATCHED' && (
          <label className="flex flex-col gap-1 text-sm">
            Số PO (bắt buộc)
            <input className={INPUT} value={poNumber} maxLength={30} onChange={(e) => setPoNumber(e.target.value)} autoFocus />
          </label>
        )}
        {cancelling && (
          <p role="alert" className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
            Hủy đề nghị {request.requestCode}? Trạng thái cuối, không đổi lại được.
          </p>
        )}
        <p className="text-xs text-slate-600 dark:text-slate-400">MATCHED, EXPIRED và CANCELLED là trạng thái cuối; hệ thống không tự hết hạn đề nghị.</p>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            Đóng
          </button>
          <button type="submit" className={cancelling ? BUTTON_DANGER : BUTTON_PRIMARY} disabled={busy}>
            {busy ? 'Đang lưu…' : cancelling ? 'Xác nhận hủy' : 'Lưu'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
