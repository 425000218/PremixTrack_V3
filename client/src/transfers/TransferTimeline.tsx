// Dòng thời gian của một đề nghị (US-SUP-14, AC-SUP-14.25, .26): tạo → đồng ý → gửi ERP (mỗi lần một mục) → nhận số TO → đã xuất → đã nhận.
// Chỉ hiện dữ liệu API đã lọc (Q-114), không tự suy ra bước. Trạng thái có chữ và hình riêng, không chỉ dựa vào màu; danh sách có thứ tự cho trình đọc màn hình.
import { useEffect, useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { transfersSearchPath } from '../position/pairLinks';
import { Button } from '../ui/Button';
import { StatusChip, type ChipTone } from '../ui/StatusChip';
import { ALERT_ERROR, ALERT_WARN, FOCUS_RING } from '../ui/styles';
import { getTransferRequestTimeline, type TimelineState, type TimelineStep, type TransferRequestTimeline } from './transferRequestApi';
import { localStamp } from './transferRequestLogic';

const TONE: Record<TimelineState, ChipTone> = { DONE: 'success', FAILED: 'danger', IN_PROGRESS: 'info', WAITING: 'neutral', SKIPPED: 'neutral' };

function StepItem({ step: s, last }: { step: TimelineStep; last: boolean }) {
  const { t, fmt, language } = useI18n();
  const { user } = useAuth();
  const l = t.transferRequests.timeline;
  const stamp = s.date ? fmt.date(s.date, user?.timeZone ?? 'UTC') : localStamp(s.occurredAtLocal);
  const name = s.attempt !== null ? `${l.step[s.step]} (${l.attempt(fmt.int(s.attempt))})` : l.step[s.step];
  return (
    <li className="relative flex gap-3 pb-3 last:pb-0">
      {!last && <span aria-hidden="true" className="absolute bottom-0 left-[0.4375rem] top-4 w-px bg-line-strong" />}
      <span aria-hidden="true" className={`relative mt-1 size-3.5 shrink-0 rounded-chip border-2 ${s.state === 'DONE' ? 'border-success bg-success' : s.state === 'FAILED' ? 'border-danger bg-danger' : s.state === 'IN_PROGRESS' ? 'border-info bg-surface-raised' : 'border-line-strong bg-surface-raised'}`} />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
          <span className="font-medium">{name}</span>
          <StatusChip tone={TONE[s.state]}>{l.state[s.state]}</StatusChip>
        </div>
        {(s.actor || stamp) && (
          <p className="text-xs text-fg-muted">
            {s.actor && l.by(s.actor)}
            {s.actor && stamp && ' · '}
            {stamp && <time dateTime={s.date ?? s.occurredAt ?? undefined}>{stamp}</time>}
          </p>
        )}
        {s.transferNumber && (
          <p className="text-xs [overflow-wrap:anywhere]">
            <Link className={`rounded text-primary hover:underline ${FOCUS_RING}`} to={transfersSearchPath(s.transferNumber)} aria-label={t.transferRequests.col.openToList(s.transferNumber)}>
              {l.toNumber(s.transferNumber)}
            </Link>
          </p>
        )}
        {s.idempotentReplay === true && <p className="text-xs text-fg-muted">{l.replay}</p>}
        {s.state === 'FAILED' && (
          <p className={`${ALERT_ERROR} mt-1 text-xs [overflow-wrap:anywhere]`}>
            {s.errorMessage?.[language]}
            {s.errorCode && <span className="block font-mono">{l.errorCode(s.errorCode)}</span>}
            {s.erpErrorCode && <span className="block font-mono">{l.erpCode(s.erpErrorCode)}</span>}
          </p>
        )}
      </div>
    </li>
  );
}

export function TransferTimeline({ transferRequestId, reloadKey }: { transferRequestId: number; reloadKey: number }) {
  const { t, language } = useI18n();
  const l = t.transferRequests.timeline;
  const titleId = useId();
  const [data, setData] = useState<TransferRequestTimeline | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    getTransferRequestTimeline(transferRequestId, controller.signal)
      .then((res) => {
        setData(res);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setState('error');
      });
    return () => controller.abort();
  }, [transferRequestId, reloadKey, retry]);

  return (
    <section className="flex flex-col gap-2" aria-labelledby={titleId}>
      <h3 id={titleId} className="text-sm font-semibold text-primary">
        {l.title}
      </h3>
      {state === 'loading' && (
        <p role="status" className="text-sm text-fg-muted">
          {l.loading}
        </p>
      )}
      {state === 'error' && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{l.error}</span>
          <Button size="sm" onClick={() => setRetry((n) => n + 1)}>
            {l.retry}
          </Button>
        </div>
      )}
      {state === 'ready' && data?.autoIssue && (
        <p className={ALERT_WARN}>
          <strong className="block">{l.autoIssue}</strong>
          {data.autoIssue.message[language]}
        </p>
      )}
      {state === 'ready' && data && (
        <ol className="flex flex-col" aria-labelledby={titleId}>
          {data.steps.map((s, i) => (
            <StepItem key={`${s.step}-${s.attempt ?? i}`} step={s} last={i === data.steps.length - 1} />
          ))}
        </ol>
      )}
    </section>
  );
}
