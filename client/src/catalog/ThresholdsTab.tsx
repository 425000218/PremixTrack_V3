// Tab "Ngưỡng theo cặp" (F02b, US-SUP-09): ghi đè Warning, Overstock, số ngày an toàn, N riêng, định mức một chuyến của từng cặp.
// Mọi người đã đăng nhập xem được (A5, lọc theo nhà máy gán); nút Thêm / Sửa / Xóa chỉ hiện khi có threshold.edit (ADMIN, PLANNER).
// Danh sách chỉ hiện giá trị ghi đè thô; mức cảnh báo của cặp xem ở bảng Vị thế (cùng một cách tính, không tính lại ở đây).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta , localizeApiMessage } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { listFactoryOptions, type Factory } from './catalogApi';
import { ThresholdDialog, type PairRef } from './CatalogDialogs';
import { listThresholds, type SystemConfig, type Threshold } from './catalogWriteApi';

const dash = <span className="text-slate-400">—</span>;

export function ThresholdsTab({ config }: { config: SystemConfig | null }) {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const tRef = useRef(t);
  tRef.current = t;
  const num = (v: number | null) => (v === null ? dash : fmt.dec(v, 3));
  const formatInstant = (iso: string | null) => fmt.date(iso, user?.timeZone ?? '');
  const canEdit = can(user, 'threshold.edit');
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'factoryCode' });
  const [factoryId, setFactoryId] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<Threshold[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [dialog, setDialog] = useState<{ target: PairRef | null } | null>(null);

  const queryString = useMemo(() => toQueryString(query, { factoryId }), [query, factoryId]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listThresholds(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : tRef.current.catalog.thresholds.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  const toRef = (r: Threshold): PairRef => ({ factoryId: r.factoryId, factoryCode: r.factoryCode, materialId: r.materialId, materialCode: r.materialCode, materialName: r.materialName });
  const h = t.catalog.thresholds;

  const columns: Column<Threshold>[] = [
    {
      key: 'factoryCode',
      label: h.factory,
      sortKey: 'factoryCode',
      render: (r) => (
        <div>
          <span className="font-medium">{r.factoryCode}</span>
          {r.factoryName && <div className="text-xs text-slate-500 dark:text-slate-400">{r.factoryName}</div>}
        </div>
      ),
    },
    { key: 'materialCode', label: h.code, sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: h.name, sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'warningDays', label: h.warning, sortKey: 'warningDays', className: 'text-right', render: (r) => num(r.warningDays) },
    { key: 'overstockDays', label: h.overstock, sortKey: 'overstockDays', className: 'text-right', render: (r) => num(r.overstockDays) },
    { key: 'safetyDays', label: h.safety, sortKey: 'safetyDays', className: 'text-right', render: (r) => num(r.safetyDays) },
    { key: 'deliveryDays', label: h.ownN, className: 'text-right', render: (r) => num(r.deliveryDays) },
    { key: 'deliveryQtyKg', label: h.quota, sortKey: 'deliveryQtyKg', className: 'text-right', render: (r) => num(r.deliveryQtyKg) },
    { key: 'note', label: h.note, render: (r) => r.note ?? dash },
    { key: 'updatedAt', label: h.updatedAt, sortKey: 'updatedAt', render: (r) => `${formatInstant(r.updatedAt)}${r.updatedByName ? ` · ${r.updatedByName}` : ''}` },
    ...(canEdit
      ? [
          {
            key: 'actions',
            label: t.catalog.common.actions,
            render: (r: Threshold) => (
              <button type="button" className={BUTTON} onClick={() => setDialog({ target: toRef(r) })}>
                {h.edit}
              </button>
            ),
          } satisfies Column<Threshold>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">{h.intro}</p>
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{localizeApiMessage(error)}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            {t.catalog.common.retry}
          </button>
        </div>
      )}
      {canEdit && (
        <div>
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setDialog({ target: null })}>
            {h.add}
          </button>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(t) => t.thresholdId}
        meta={meta}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
        searchPlaceholder={h.search}
        emptyText={error ? t.catalog.common.emptyLoadFailed : query.search || factoryId ? t.catalog.common.emptyFiltered : h.emptyNone}
        filters={
          <label className="flex flex-col gap-1 text-sm">
            {h.factory}
            <select
              className={`${INPUT} w-auto`}
              value={factoryId}
              onChange={(e) => {
                setFactoryId(e.target.value);
                setQuery((q) => ({ ...q, page: 1 }));
              }}
            >
              <option value="">{t.catalog.common.all}</option>
              {factories.map((f) => (
                <option key={f.factoryId} value={f.factoryId}>
                  {f.factoryCode}
                </option>
              ))}
            </select>
          </label>
        }
      />
      {dialog && (
        <ThresholdDialog
          target={dialog.target}
          config={config}
          canDelete={canEdit}
          onClose={() => setDialog(null)}
          onSaved={(message) => {
            setNotice(message);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}
