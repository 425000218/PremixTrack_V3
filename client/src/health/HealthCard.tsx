// Thẻ trạng thái hệ thống (bước 0): gọi GET /api/v1/health (không cần đăng nhập) để thấy client ↔ server ↔ CSDL.
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { apiGet, ApiError , localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';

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
  UP: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  DEGRADED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  DOWN: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  NOT_RUN: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export function Badge({ value }: { value: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold ${BADGE[value] ?? BADGE.NOT_RUN}`}>{value}</span>;
}

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-200 py-2 text-sm last:border-0 dark:border-slate-800">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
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
    <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">{t.health.title}</h2>
        <button
          type="button"
          onClick={() => load()}
          className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          {t.health.recheck}
        </button>
      </div>
      {state.kind === 'loading' && <p className="text-sm text-slate-500">{t.health.checking}</p>}
      {state.kind === 'error' && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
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
    </section>
  );
}
