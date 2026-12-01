// Khu "File dự báo đã nạp" của tab Dự báo (F03b, US-SUP-11; BR-55 → BR-57): bảng version theo (tháng, nhà máy), cột "Đang dùng"
// (Mặc định / Đã chọn / —), nút "Chọn làm file chốt" và "Về mặc định" có hộp xác nhận, nhật ký chọn.
// Việc chọn file đang dùng (usage), nút có bật được không (selectable) do SERVER tính một lần (G3); giao diện chỉ hiển thị và giải thích.
// Danh sách lọc, sắp xếp, phân trang (Tất cả / 50 / 20 / 10) do API xử lý. Nút ghi chỉ hiện khi có quyền import.run (quyền thật ở server).
import { useEffect, useId, useMemo, useState } from 'react';
import { ApiError } from '../api/client';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { listSnapshotDates } from '../position/positionApi';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Dialog } from '../ui/Dialog';
import { Field, Input, Select } from '../ui/Field';
import { StatusChip } from '../ui/StatusChip';
import { ALERT_ERROR, ALERT_INFO, ALERT_OK } from '../ui/styles';
import { ForecastGroupDialog, type GroupPending } from './ForecastGroupDialog';
import { ForecastSelectionLog } from './ForecastSelectionLog';
import { RowMenu } from './RowMenu';
import { fileGroupOf, showGroupButton } from './forecastBatchLogic';
import { actionOf, defaultEffectiveDate, defaultMonthFilter, disabledReason, isPin, monthLabel, selectionBody, type RowAction } from './forecastVersionLogic';
import { useServerList } from './HistoryTab';
import { describeError, ErrorAlert, useImportFormat } from './importUi';
import { listForecastVersions, selectForecastFinal, type ForecastVersion } from './importsApi';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';

interface Pending {
  row: ForecastVersion;
  action: RowAction;
}

export function ForecastVersionsPanel({ canRun, refreshKey = 0 }: { canRun: boolean; refreshKey?: number }) {
  const { t } = useI18n();
  const v = t.imports.forecast.versions;
  const help = useHelp('imports.forecast-files');
  const { num, date, dateTime } = useImportFormat();
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'periodMonth', order: 'desc' });
  const [month, setMonth] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [latest, setLatest] = useState<string | null>(null);
  const [ready, setReady] = useState(false); // đã biết ngày chốt mới nhất (hoặc lỗi): chỉ khi đó mới tải bảng, để khỏi tải hai lần
  const [pending, setPending] = useState<Pending | null>(null);
  const [groupPending, setGroupPending] = useState<GroupPending | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [logOpen, setLogOpen] = useState(false);
  const [version, setVersion] = useState(0); // tăng sau mỗi lần ghi để tải lại bảng và nhật ký
  const noteBase = useId();
  const queryString = useMemo(() => toQueryString(query, { month, factoryId }), [query, month, factoryId]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listSnapshotDates()
      .then((d) => {
        setLatest(d[0] ?? null);
        // Lần đầu: lọc sẵn tháng của ngày chốt mới nhất, để tháng chưa dùng được không chiếm đầu bảng. "Bỏ lọc" xem mọi tháng.
        if (!ready) setMonth(defaultMonthFilter(d[0] ?? null));
      })
      .catch(() => setLatest(null))
      .finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, refreshKey]);

  const { rows, meta, loading, error, reload } = useServerList<ForecastVersion>(
    (signal) => (ready ? listForecastVersions(queryString, signal) : Promise.resolve({ data: [] as ForecastVersion[], meta: undefined })),
    [queryString, version, refreshKey, ready],
  );

  const setFilter = (apply: () => void) => {
    apply();
    setQuery((q) => ({ ...q, page: 1 }));
  };

  const factoryLabel = (r: { factoryCode: string; factoryName: string | null }) => (r.factoryName ? `${r.factoryCode} — ${r.factoryName}` : r.factoryCode);

  function renderAction(r: ForecastVersion) {
    const action = actionOf(r.usage);
    const pin = action === 'SELECT' && isPin(r.usage);
    const reason = disabledReason(r, latest);
    const label = action === 'RESET' ? v.reset : pin ? v.pin : v.select;
    const noteId = `${noteBase}-${r.periodMonth}-${r.factoryId}-${r.versionDate}`;
    const hint = reason ? v.disabled[reason] : pin ? v.pinHint : null;
    // Lý do tắt nút (và gợi ý ghim) nằm trong tooltip + biểu tượng thông tin nhỏ, không chiếm chỗ trong dòng (dòng ≤ 2 dòng chữ);
    // nút tắt không nhận focus nên lý do còn được đọc qua aria-describedby (chữ ẩn với mắt, đọc được bằng trình đọc màn hình).
    // Nút theo nhóm file (Q-075 phần 3): "Chọn cho mọi nhà máy của file" cho dòng chưa chọn, "Về mặc định cho mọi nhà máy của file" cho dòng đang "Đã chọn".
    // Điều kiện bật/tắt và danh sách nhà máy tính trong hộp thoại sau khi tải đủ nhóm (bảng phân trang nên nhóm trên trang có thể thiếu).
    const groupVisible = showGroupButton(fileGroupOf(rows, r).length, {
      factoryFilter: factoryId !== '',
      searching: query.search.trim() !== '',
      totalPages: meta?.totalPages ?? 1,
    });
    // Hành động theo CẢ FILE nằm trong menu "⋯" nhỏ cùng hàng (không thêm nút lớn ở mỗi dòng nhà máy: giữ dòng thấp, bảng không tràn).
    return (
      <div className="relative flex items-center gap-1.5 whitespace-nowrap">
        <Button
          size="sm"
          variant={action === 'SELECT' && !pin ? 'primary' : 'secondary'}
          disabled={reason !== null}
          title={hint ?? undefined}
          aria-describedby={hint ? noteId : undefined}
          aria-label={v.actionAria(label, r.factoryCode, monthLabel(r.periodMonth), date(r.versionDate))}
          onClick={() => setPending({ row: r, action })}
        >
          {label}
        </Button>
        {hint && (
          <>
            <span role="img" aria-label={v.whyDisabled} title={hint} className="inline-flex size-5 shrink-0 cursor-help items-center justify-center rounded border border-line-strong text-xs font-semibold text-fg-muted">
              i
            </span>
            <span id={noteId} className="sr-only">
              {hint}
            </span>
          </>
        )}
        {groupVisible && (
          <RowMenu
            label={v.group.menu(monthLabel(r.periodMonth), date(r.versionDate))}
            items={[
              { key: 'select', label: v.group.select, onSelect: () => setGroupPending({ anchor: r, action: 'SELECT' }) },
              { key: 'reset', label: v.group.reset, onSelect: () => setGroupPending({ anchor: r, action: 'RESET' }) },
            ]}
          />
        )}
      </div>
    );
  }

  const columns: Column<ForecastVersion>[] = [
    { key: 'periodMonth', label: v.col.month, sortKey: 'periodMonth', render: (r) => monthLabel(r.periodMonth), className: 'whitespace-nowrap' },
    {
      key: 'factoryCode',
      label: v.col.factory,
      sortKey: 'factoryCode',
      render: (r) => <span title={factoryLabel(r)}>{r.factoryCode}</span>,
      className: 'whitespace-nowrap',
    },
    { key: 'versionDate', label: v.col.versionDate, sortKey: 'versionDate', render: (r) => date(r.versionDate), className: 'whitespace-nowrap' },
    {
      key: 'fileName',
      label: v.col.file,
      sortKey: 'fileName',
      render: (r) => (
        <span className="block max-w-36 truncate" title={r.fileName}>
          {r.fileName}
        </span>
      ),
    },
    {
      key: 'importedAt',
      label: v.col.imported,
      sortKey: 'importedAt',
      render: (r) => (
        <span className="flex flex-col leading-tight">
          <span>{dateTime(r.importedAt)}</span>
          <span className="text-xs text-fg-muted">{r.importedByUsername}</span>
        </span>
      ),
      className: 'whitespace-nowrap',
    },
    { key: 'pairCount', label: v.col.pairs, sortKey: 'pairCount', render: (r) => num(r.pairCount), className: 'whitespace-nowrap text-right' },
    { key: 'totalKg', label: v.col.totalKg, sortKey: 'totalKg', render: (r) => num(r.totalKg), className: 'whitespace-nowrap text-right' },
    {
      key: 'usage',
      label: v.col.usage,
      render: (r) =>
        r.usage === 'SELECTED' ? (
          <StatusChip tone="info">{v.usage.SELECTED}</StatusChip>
        ) : r.usage === 'DEFAULT' ? (
          <StatusChip tone="success">{v.usage.DEFAULT}</StatusChip>
        ) : (
          <span aria-label={v.usage.NONE}>—</span>
        ),
    },
    ...(canRun ? [{ key: 'actions', label: v.col.actions, render: renderAction, className: 'whitespace-nowrap' } satisfies Column<ForecastVersion>] : []),
  ];

  return (
    <Card title={v.title} band bodyClassName="flex flex-col gap-3 p-4" actions={<HelpButton help={help} />}>
      <HelpPanel help={help} lines={[v.intro]} />
      {!canRun && <p className={ALERT_INFO}>{v.noPermission}</p>}
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice}
        </p>
      )}
      {error && <ErrorAlert error={{ message: error, details: [] }} onRetry={reload} />}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => `${r.periodMonth}|${r.factoryId}|${r.versionDate}`}
        meta={meta}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
        searchPlaceholder={v.searchPlaceholder}
        emptyText={error ? v.loadFailed : v.empty}
        filters={
          <>
            <Field label={v.filter.month}>
              {(c) => <Input {...c} type="month" className="w-auto" value={month} onChange={(e) => setFilter(() => setMonth(e.target.value))} />}
            </Field>
            <Field label={v.filter.factory}>
              {(c) => (
                <Select {...c} className="w-auto" value={factoryId} onChange={(e) => setFilter(() => setFactoryId(e.target.value))}>
                  <option value="">{t.imports.common.all}</option>
                  {factories.map((f) => (
                    <option key={f.factoryId} value={f.factoryId}>
                      {factoryLabel(f)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Button
              onClick={() =>
                setFilter(() => {
                  setMonth('');
                  setFactoryId('');
                })
              }
            >
              {v.filter.clear}
            </Button>
          </>
        }
      />
      <div>
        <Button aria-expanded={logOpen} onClick={() => setLogOpen((open) => !open)}>
          {logOpen ? v.log.hide : v.log.show}
        </Button>
      </div>
      {logOpen && <ForecastSelectionLog month={month} factoryId={factoryId} reloadKey={version + refreshKey} />}
      {groupPending && (
        <ForecastGroupDialog
          pending={groupPending}
          latest={latest}
          canRun={canRun}
          onClose={() => setGroupPending(null)}
          onChanged={() => setVersion((n) => n + 1)}
        />
      )}
      {pending && (
        <ConfirmSelection
          pending={pending}
          latest={latest}
          onClose={() => setPending(null)}
          onDone={(message) => {
            setPending(null);
            setNotice(message);
            setVersion((n) => n + 1);
          }}
          onStale={() => setVersion((n) => n + 1)}
        />
      )}
    </Card>
  );
}

function ConfirmSelection({
  pending,
  latest,
  onClose,
  onDone,
  onStale,
}: {
  pending: Pending;
  latest: string | null;
  onClose(): void;
  onDone(message: string): void;
  onStale(): void;
}) {
  const { t } = useI18n();
  const v = t.imports.forecast.versions;
  const { date } = useImportFormat();
  const { row, action } = pending;
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ heading: string; message: string; details: string[] } | null>(null);
  const month = monthLabel(row.periodMonth);
  const pin = action === 'SELECT' && isPin(row.usage);
  // Chỉ để HIỂN THỊ: server tự quyết ngày hiệu lực cùng quy tắc (BR-57) vì yêu cầu không gửi effectiveDate.
  const effective = latest ? defaultEffectiveDate(latest, row.periodMonth) : null;

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const saved = await selectForecastFinal({ ...selectionBody(row, action), ...(reason.trim() ? { reason: reason.trim() } : {}) });
      onDone(
        action === 'RESET'
          ? v.done.reset(row.factoryCode, month, date(saved.effectiveDate))
          : v.done.select(row.factoryCode, month, date(row.versionDate), date(saved.effectiveDate)),
      );
    } catch (err) {
      const view = describeError(err);
      if (view) {
        const status = err instanceof ApiError ? err.status : 0;
        const heading = status === 400 ? v.error.s400 : status === 403 ? v.error.s403 : status === 404 ? v.error.s404 : status === 409 ? v.error.s409 : v.error.other;
        setError({ heading, message: view.message, details: view.details });
        if (status === 404 || status === 409) onStale(); // danh sách có thể đã đổi: tải lại bên dưới hộp thoại
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog title={action === 'RESET' ? v.confirm.resetTitle : pin ? v.confirm.pinTitle : v.confirm.selectTitle} onClose={busy ? () => undefined : onClose}>
      <div className="flex flex-col gap-3 text-sm">
        <p>
          {action === 'RESET'
            ? v.confirm.resetBody(row.factoryCode, month)
            : (pin ? v.confirm.pinBody : v.confirm.selectBody)(row.factoryCode, month, date(row.versionDate), row.fileName)}
        </p>
        {effective && (
          <>
            <p className="font-semibold">{v.confirm.effective(date(effective))}</p>
            {!pin && <p className={ALERT_INFO}>{v.confirm.impact(row.factoryCode, date(effective))}</p>}
          </>
        )}
        <Field label={v.confirm.reasonLabel}>{(c) => <Input {...c} maxLength={200} value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)} />}</Field>
        {error && (
          <div className={ALERT_ERROR} role="alert">
            <p className="font-semibold">{error.heading}</p>
            <p>{error.message}</p>
            {error.details.length > 0 && (
              <ul className="mt-1 list-disc pl-5">
                {error.details.map((d, i) => (
                  <li key={i}>{d}</li>
                ))}
              </ul>
            )}
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button disabled={busy} onClick={onClose}>
            {v.confirm.cancel}
          </Button>
          <Button variant="primary" loading={busy} onClick={confirm}>
            {v.confirm.confirm}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
