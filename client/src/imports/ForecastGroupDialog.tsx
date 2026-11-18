// Hộp thoại "Chọn / Về mặc định cho mọi nhà máy của file" (US-SUP-11, AC-SUP-11.7; Q-075 phần 3). Không có endpoint mới: tải đủ các nhà máy của file
// (GET versions lọc tháng, pageSize=all), rồi gọi PUT /imports/forecast/selection lần lượt từng nhà máy. Lỗi từng phần: nhà máy lỗi được liệt kê
// kèm lý do, nhà máy đã xong được giữ, có nút "Thử lại các nhà máy lỗi". Mỗi nhà máy một dòng nhật ký như chọn lẻ. Quy tắc nằm ở forecastBatchLogic.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { DEFAULT_TABLE_QUERY, toQueryString } from '../ui/DataTable';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, ALERT_INFO, ALERT_OK } from '../ui/styles';
import { fileGroupOf, planGroup, retryFailed, runBatch, type BatchResult } from './forecastBatchLogic';
import { defaultEffectiveDate, monthLabel, type RowAction } from './forecastVersionLogic';
import { describeError, useImportFormat } from './importUi';
import { listForecastVersions, selectForecastFinal, type ForecastVersion } from './importsApi';

export interface GroupPending {
  anchor: ForecastVersion;
  action: RowAction;
}

export function ForecastGroupDialog({
  pending,
  latest,
  canRun,
  onClose,
  onChanged,
}: {
  pending: GroupPending;
  latest: string | null;
  canRun: boolean;
  onClose(): void;
  /** Gọi sau mỗi lần ghi (xong hoặc xong một phần) để bảng và nhật ký phía sau tải lại. */
  onChanged(): void;
}) {
  const { t } = useI18n();
  const g = t.imports.forecast.versions.group;
  const v = t.imports.forecast.versions;
  const { date } = useImportFormat();
  const { anchor, action } = pending;
  const month = monthLabel(anchor.periodMonth);

  const [group, setGroup] = useState<ForecastVersion[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [progress, setProgress] = useState<{ n: number; total: number } | null>(null);
  const [result, setResult] = useState<BatchResult<ForecastVersion> | null>(null);
  const busy = progress !== null;

  const load = useCallback(() => {
    setLoadError(false);
    setGroup(null);
    const qs = toQueryString({ ...DEFAULT_TABLE_QUERY, pageSize: 'all', sort: 'factoryCode' }, { month: anchor.periodMonth.slice(0, 7) });
    listForecastVersions(qs)
      .then((res) => setGroup(fileGroupOf(res.data, anchor)))
      .catch(() => setLoadError(true));
  }, [anchor]);

  useEffect(load, [load]);

  const plan = useMemo(() => (group ? planGroup(group, action, latest, canRun) : null), [group, action, latest, canRun]);
  const effective = latest ? defaultEffectiveDate(latest, anchor.periodMonth) : null;

  const run = (body: Parameters<typeof selectForecastFinal>[0]) => selectForecastFinal(body);
  const onProgress = (n: number, total: number) => setProgress({ n, total });

  async function start(retry: boolean) {
    if (!plan) return;
    setProgress({ n: 0, total: retry && result ? result.failed.length : plan.targets.length });
    try {
      const next = retry && result ? await retryFailed(result, action, run, onProgress) : await runBatch(plan.targets, action, run, onProgress);
      setResult(next);
      onChanged();
    } finally {
      setProgress(null);
    }
  }

  const failureText = (status: number, error: unknown): string => {
    const heading = status === 400 ? v.error.s400 : status === 403 ? v.error.s403 : status === 404 ? v.error.s404 : status === 409 ? v.error.s409 : v.error.other;
    if (status === 401) return g.sessionExpired;
    const view = describeError(error);
    return view?.message ? `${heading} (${view.message})` : heading;
  };

  const title = action === 'RESET' ? g.resetTitle : g.selectTitle;
  const codes = (rows: { factoryCode: string }[]) => rows.map((r) => r.factoryCode).join(', ');

  return (
    <Dialog title={title} onClose={busy ? () => undefined : onClose}>
      <div className="flex flex-col gap-3 text-sm" aria-busy={busy || undefined}>
        {!group && !loadError && (
          <p role="status" className="text-fg-muted">
            {g.loading}
          </p>
        )}
        {loadError && (
          <div className={ALERT_ERROR} role="alert">
            <p>{g.loadFailed}</p>
            <Button className="mt-2" onClick={load}>
              {g.retryLoad}
            </Button>
          </div>
        )}

        {plan && !result && (
          <>
            <p>{(action === 'RESET' ? g.resetBody : g.selectBody)(month, date(anchor.versionDate), anchor.fileName)}</p>
            {plan.blockers.length > 0 && (
              <div className={ALERT_ERROR} role="alert">
                <p>{g.blocked(codes(plan.blockers), v.disabled[plan.blockers[0]!.reason])}</p>
                {plan.blockers.length > 1 && (
                  <ul className="mt-1 list-disc pl-5">
                    {plan.blockers.map((b) => (
                      <li key={b.factoryCode}>
                        {b.factoryCode}: {v.disabled[b.reason]}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {plan.blockers.length === 0 && plan.targets.length === 0 && <p className={ALERT_INFO}>{action === 'RESET' ? g.nothingToReset : g.nothingToChange}</p>}
            {plan.targets.length > 0 && (
              <div>
                <p className="font-semibold">{g.factories(plan.targets.length)}</p>
                <ul className="mt-1 flex flex-wrap gap-1.5" aria-label={g.factories(plan.targets.length)}>
                  {plan.targets.map((r) => (
                    <li key={r.factoryId} title={r.factoryName ?? r.factoryCode} className="rounded-chip border border-line-strong bg-surface-muted px-2 py-0.5 font-medium">
                      {r.factoryCode}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {plan.skipped.length > 0 && plan.targets.length > 0 && <p className="text-fg-muted">{g.skipped(codes(plan.skipped))}</p>}
            {effective && plan.targets.length > 0 && (
              <>
                <p className="font-semibold">{v.confirm.effective(date(effective))}</p>
                {action === 'SELECT' && <p className={ALERT_INFO}>{g.impact(date(effective))}</p>}
              </>
            )}
          </>
        )}

        {busy && progress && (
          <div role="status" aria-live="polite">
            <p className="font-semibold">{g.progress(progress.n, progress.total)}</p>
            <progress className="mt-1 h-2 w-full" max={progress.total} value={progress.n} aria-label={g.progress(progress.n, progress.total)} />
          </div>
        )}

        {result && !busy && (
          <>
            <p role="status" className={result.failed.length === 0 ? ALERT_OK : result.done.length === 0 ? ALERT_ERROR : ALERT_INFO}>
              {result.failed.length === 0 ? g.okAll(result.done.length) : result.done.length === 0 ? g.failedAll(result.failed.length) : g.okPartial(result.done.length, result.failed.length)}
            </p>
            {result.failed.length > 0 && (
              <div className={ALERT_ERROR} role="alert">
                <p className="font-semibold">{g.failedTitle}</p>
                <ul className="mt-1 list-disc pl-5">
                  {result.failed.map((f) => (
                    <li key={f.row.factoryId}>
                      <span className="font-semibold">{f.row.factoryCode}</span>: {failureText(f.status, f.error)}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>
            {result ? g.close : v.confirm.cancel}
          </Button>
          {result && result.failed.length > 0 && (
            <Button variant="primary" loading={busy} onClick={() => start(true)}>
              {g.retry}
            </Button>
          )}
          {!result && plan && (
            <Button variant="primary" loading={busy} disabled={!plan.enabled} onClick={() => start(false)}>
              {v.confirm.confirm}
            </Button>
          )}
        </div>
      </div>
    </Dialog>
  );
}
