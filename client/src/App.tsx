// Trang khung của bước 0: gọi GET /api/v1/health để chứng minh client ↔ server ↔ (CSDL) thông nhau.
// Các màn hình nghiệp vụ chép từ bản FE theo từng bước sau.
import { useCallback, useEffect, useState } from 'react';
import { apiGet, ApiError } from './api/client';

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

type State =
  | { kind: 'loading' }
  | { kind: 'ok'; message: string; report: HealthReport }
  | { kind: 'error'; message: string };

const BADGE: Record<string, string> = {
  UP: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300',
  DEGRADED: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300',
  DOWN: 'bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300',
  NOT_RUN: 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

function Badge({ value }: { value: string }) {
  return <span className={`rounded px-2 py-0.5 text-xs font-semibold ${BADGE[value] ?? BADGE.NOT_RUN}`}>{value}</span>;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b border-slate-200 py-2 text-sm last:border-0 dark:border-slate-800">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-right font-medium">{children}</dd>
    </div>
  );
}

export function App() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback((signal?: AbortSignal) => {
    setState({ kind: 'loading' });
    apiGet<HealthReport>('/health', signal)
      .then((res) => setState({ kind: 'ok', message: res.message, report: res.data }))
      .catch((err: unknown) => {
        if (signal?.aborted) return;
        setState({ kind: 'error', message: err instanceof ApiError ? err.message : 'Không gọi được server' });
      });
  }, []);

  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal);
    return () => ctrl.abort();
  }, [load]);

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-6 px-4 py-12">
      <header>
        <h1 className="text-2xl font-bold">PremixTrack</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Theo dõi tồn kho, đặt hàng nguyên liệu premix · bản 3 (khung)</p>
      </header>

      <section className="rounded-lg border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-semibold">Trạng thái hệ thống</h2>
          <button
            type="button"
            onClick={() => load()}
            className="rounded border border-slate-300 px-3 py-1 text-sm hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            Kiểm tra lại
          </button>
        </div>

        {state.kind === 'loading' && <p className="text-sm text-slate-500">Đang kiểm tra…</p>}

        {state.kind === 'error' && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {state.message}
          </p>
        )}

        {state.kind === 'ok' && (
          <>
            <p className="mb-2 text-sm">{state.message}</p>
            <dl>
              <Row label="Ứng dụng">
                <Badge value={state.report.status} />
              </Row>
              <Row label="Hôm nay">
                {state.report.today.split('-').reverse().join('/')} ({state.report.timeZone})
              </Row>
              <Row label={`CSDL ${state.report.database.name}`}>
                <Badge value={state.report.database.status} />
              </Row>
              {state.report.database.reason && <Row label="Lý do">{state.report.database.reason}</Row>}
              {state.report.database.compatibilityLevel !== undefined && (
                <Row label="Mức tương thích">
                  {state.report.database.compatibilityLevel} {state.report.database.compatibilityOk ? '✓' : '(cần 150)'}
                </Row>
              )}
            </dl>
          </>
        )}
      </section>
    </main>
  );
}
