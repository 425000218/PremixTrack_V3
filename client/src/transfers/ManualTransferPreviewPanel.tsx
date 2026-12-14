// Xem trước hai kho ở bước xem lại của hộp Chuyển hàng (US-SUP-15, BR-83; AC-SUP-15.30 → .37). Mọi số (kg, số ngày, ngày hết hàng, mức, lượng đã hứa)
// do server trả; ở đây chỉ hiển thị (G3). Nơi dùng gắn `key` theo tham số (manualPreviewKey): đổi chiều, nhà máy hay số kg là một khối mới, request cũ bị hủy.
// Không tải được thì chỉ báo và cho thử lại, không chặn tạo: server kiểm lại lúc tạo (AC-SUP-15.35).
import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { LevelBadge } from '../ui/LevelBadge';
import { ALERT_ERROR } from '../ui/styles';
import { getManualTransferPreview, type ManualPreviewFactory, type ManualPreviewParams, type ManualPreviewStock, type ManualTransferPreview } from './transferRequestApi';
import { classifyManualFailure } from './transferRequestLogic';

type State = { kind: 'loading' } | { kind: 'ready'; data: ManualTransferPreview } | { kind: 'failed'; maxKg: number | null };

export function ManualTransferPreviewPanel({ params }: { params: ManualPreviewParams }) {
  const { t, fmt } = useI18n();
  const m = t.transferRequests.manual;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const { factoryId, partnerFactoryId, direction, materialId, requestedQtyKg } = params;

  useEffect(() => {
    const controller = new AbortController();
    setState({ kind: 'loading' });
    getManualTransferPreview({ factoryId, partnerFactoryId, direction, materialId, requestedQtyKg }, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setState({ kind: 'ready', data });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const failure = classifyManualFailure(err);
        setState({ kind: 'failed', maxKg: failure.kind === 'overCap' ? failure.maxKg : null });
      });
    return () => controller.abort();
  }, [factoryId, partnerFactoryId, direction, materialId, requestedQtyKg, attempt]);

  if (state.kind === 'loading') {
    return (
      <p role="status" className="text-fg-muted">
        {m.previewLoading}
      </p>
    );
  }
  if (state.kind === 'failed') {
    return (
      <div role="alert" className={`${ALERT_ERROR} flex flex-col items-start gap-2`}>
        <p>{state.maxKg === null ? m.previewError : m.overCap(fmt.dec(state.maxKg))}</p>
        {state.maxKg === null && (
          <Button size="sm" onClick={() => setAttempt((a) => a + 1)}>
            {m.previewRetry}
          </Button>
        )}
      </div>
    );
  }

  const { donor, receiver } = state.data;
  return (
    <div className="flex flex-col gap-2">
      <FactoryPreview title={m.previewDonor(donor.factoryCode)} factory={donor} />
      {donor.committedKg > 0 && <p className="text-xs text-fg-muted">{m.previewCommitted(fmt.dec(donor.committedKg), fmt.dec(donor.sentOutKg), fmt.dec(donor.plannedOutKg))}</p>}
      <FactoryPreview title={m.previewReceiver(receiver.factoryCode)} factory={receiver} />
    </div>
  );
}

function FactoryPreview({ title, factory }: { title: string; factory: ManualPreviewFactory }) {
  const { t } = useI18n();
  const m = t.transferRequests.manual;
  return (
    <section aria-label={title} className="rounded-control border border-line">
      <h3 className="border-b border-line px-2 py-1 font-semibold [overflow-wrap:anywhere]">{title}</h3>
      <dl className="grid grid-cols-2 divide-x divide-line">
        <StockColumn label={m.previewCurrent} stock={factory.current} />
        <StockColumn label={m.previewAfter} stock={factory.after} />
      </dl>
    </section>
  );
}

function StockColumn({ label, stock }: { label: string; stock: ManualPreviewStock | null }) {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const m = t.transferRequests.manual;
  return (
    <div className="flex min-w-0 flex-col items-start gap-0.5 p-2 tabular-nums">
      <dt className="text-xs text-fg-muted">{label}</dt>
      {stock === null ? (
        <dd className="text-fg-muted">{m.partnerNoStock}</dd>
      ) : (
        <>
          <dd className="font-semibold">{m.kgValue(fmt.dec(stock.kg))}</dd>
          {/* Không nhu cầu: không có số ngày, ngày hết hàng; chữ này thay cả nhãn mức (BR-11). */}
          {stock.doi === null ? (
            <dd>{t.position.level.NO_DEMAND}</dd>
          ) : (
            <>
              <dd className="font-medium">{m.previewDays(fmt.day1(stock.doi))}</dd>
              {stock.stockoutDate !== null && <dd className="text-xs text-fg-muted">{m.previewStockout(fmt.date(stock.stockoutDate, user?.timeZone ?? 'UTC'))}</dd>}
              <dd>
                <LevelBadge level={stock.level} />
              </dd>
            </>
          )}
        </>
      )}
    </div>
  );
}
