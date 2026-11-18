// Thẻ trạng thái hệ thống (bước 0): gọi GET /api/v1/health (không cần đăng nhập) để thấy client ↔ server ↔ CSDL.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiGet, ApiError , localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { ALERT_ERROR } from '../ui/styles';

interface HealthReport {
  status: 'UP' | 'DEGRADED';
  serverTimeUtc: string;
  timeZone: string;
  today: string;
  database: {
    status: 'UP' | 'DOWN' | 'NOT_RUN';
    name: string;
    compatibilityLevel?: number;
    compatibilityOk?: boolean;
    responseTimeMs?: number;
    reason?: string;
  };
}

type State = { kind: 'loading' } | { kind: 'ok'; message: string; report: HealthReport } | { kind: 'error'; message: string };

const BADGE: Record<string, string> = {
  UP: 'bg-success-soft text-success-soft-fg',
  DEGRADED: 'bg-warning-soft text-warning-soft-fg',
  DOWN: 'bg-danger-soft text-danger-soft-fg',
  NOT_RUN: 'bg-level-none text-level-none-fg',
};

export function Badge({ value }: { value: string }) {
  return <span className={`rounded-chip px-2 py-0.5 text-xs font-semibold ${BADGE[value] ?? BADGE.NOT_RUN}`}>{value}</span>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-2 text-sm last:border-0">
      <dt className="text-fg-muted">{label}</dt>
      <dd className="text-right font-medium break-all">{children}</dd>
    </div>
  );
}

export function HealthCard() {
  const { t } = useI18n();
  // Chữ lỗi dự phòng đọc qua ref để đổi ngôn ngữ không làm tải lại trạng thái.
  const tRef = useRef(t);
  tRef.current = t;
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback((signal?: AbortSignal) => {
    setState({ kind: 'loading' });
    apiGet<HealthReport>('/health', signal)
      .then((res) => setState({ kind: 'ok', message: res.message, report: res.data }))
      .catch((err: unknown) => {
        if (signal?.aborted) return;
        setState({ kind: 'error', message: err instanceof ApiError ? err.message : tRef.current.common.api.network });
      });
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  return (
    <Card
      title={t.health.title}
      band
      actions={
        <Button size="sm" onClick={() => load()}>
          {t.health.recheck}
        </Button>
      }
    >
      {state.kind === 'loading' && <p className="text-sm text-fg-muted">{t.health.checking}</p>}
      {state.kind === 'error' && (
        <p role="alert" className={ALERT_ERROR}>
          {localizeApiMessage(state.message)}
        </p>
      )}
      {state.kind === 'ok' && (
        <>
          <p className="mb-2 text-sm">{state.message}</p>
          <dl>
            <Row label={t.health.app}>
              <Badge value={state.report.status} />
            </Row>
            <Row label={t.health.today}>
              {state.report.today.split('-').reverse().join('/')} ({state.report.timeZone})
            </Row>
            <Row label={t.health.database(state.report.database.name)}>
              <Badge value={state.report.database.status} />
            </Row>
            {state.report.database.reason && <Row label={t.health.reason}>{state.report.database.reason}</Row>}
            {state.report.database.compatibilityLevel !== undefined && (
              <Row label={t.health.compatibility}>
                {state.report.database.compatibilityLevel} {state.report.database.compatibilityOk ? '✓' : t.health.needLevel}
              </Row>
            )}
          </dl>
        </>
      )}
    </Card>
  );
}
