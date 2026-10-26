// Tab "Ngưỡng theo cặp" (F02b, US-SUP-09): ghi đè Warning, Overstock, số ngày an toàn, N riêng, định mức một chuyến của từng cặp.
// Mọi người đã đăng nhập xem được (A5, lọc theo nhà máy gán); nút Thêm / Sửa / Xóa chỉ hiện khi có threshold.edit (ADMIN, PLANNER).
// Danh sách chỉ hiện giá trị ghi đè thô; mức cảnh báo của cặp xem ở bảng Vị thế (cùng một cách tính, không tính lại ở đây).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, ALERT_OK, BUTTON, BUTTON_PRIMARY, INPUT } from '../ui/styles';
import { listFactoryOptions, type Factory } from './catalogApi';
import { ThresholdDialog, type PairRef } from './CatalogDialogs';
import { listThresholds, type SystemConfig, type Threshold } from './catalogWriteApi';

const NUMBER = new Intl.NumberFormat('en-US');
const dash = <span className="text-slate-400">—</span>;
const num = (v: number | null) => (v === null ? dash : NUMBER.format(v));

function formatInstant(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
}

export function ThresholdsTab({ config }: { config: SystemConfig | null }) {
  const { user } = useAuth();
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
        setError(err instanceof ApiError ? err.message : 'Không tải được danh sách ngưỡng');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  const toRef = (t: Threshold): PairRef => ({ factoryId: t.factoryId, factoryCode: t.factoryCode, materialId: t.materialId, materialCode: t.materialCode, materialName: t.materialName });

  const columns: Column<Threshold>[] = [
    {
      key: 'factoryCode',
      label: 'Nhà máy',
      sortKey: 'factoryCode',
      render: (t) => (
        <div>
          <span className="font-medium">{t.factoryCode}</span>
          {t.factoryName && <div className="text-xs text-slate-500 dark:text-slate-400">{t.factoryName}</div>}
        </div>
      ),
    },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (t) => t.materialCode },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (t) => t.materialName },
    { key: 'warningDays', label: 'Warning (ngày)', sortKey: 'warningDays', className: 'text-right', render: (t) => num(t.warningDays) },
    { key: 'overstockDays', label: 'Overstock (ngày)', sortKey: 'overstockDays', className: 'text-right', render: (t) => num(t.overstockDays) },
    { key: 'safetyDays', label: 'An toàn (ngày)', sortKey: 'safetyDays', className: 'text-right', render: (t) => num(t.safetyDays) },
    { key: 'deliveryDays', label: 'N riêng (ngày)', className: 'text-right', render: (t) => num(t.deliveryDays) },
    { key: 'deliveryQtyKg', label: 'Định mức (kg)', sortKey: 'deliveryQtyKg', className: 'text-right', render: (t) => num(t.deliveryQtyKg) },
    { key: 'note', label: 'Ghi chú', render: (t) => t.note ?? dash },
    { key: 'updatedAt', label: 'Sửa lúc', sortKey: 'updatedAt', render: (t) => `${formatInstant(t.updatedAt)}${t.updatedByName ? ` · ${t.updatedByName}` : ''}` },
    ...(canEdit
      ? [
          {
            key: 'actions',
            label: 'Thao tác',
            render: (t: Threshold) => (
              <button type="button" className={BUTTON} onClick={() => setDialog({ target: toRef(t) })}>
                Sửa
              </button>
            ),
          } satisfies Column<Threshold>,
        ]
      : []),
  ];

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Chỉ lưu phần ghi đè; ô trống dùng mặc định trong Cấu hình chung. Mức cảnh báo của từng cặp xem ở bảng Vị thế.
      </p>
      {notice && (
        <p role="status" className={ALERT_OK}>
          {notice}
        </p>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}
      {canEdit && (
        <div>
          <button type="button" className={BUTTON_PRIMARY} onClick={() => setDialog({ target: null })}>
            Thêm ghi đè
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
        searchPlaceholder="Mã nhà máy, mã, tên nguyên liệu, ghi chú"
        emptyText={error ? 'Không tải được dữ liệu' : query.search || factoryId ? 'Không có dòng nào khớp bộ lọc' : 'Chưa có cặp nào ghi đè ngưỡng'}
        filters={
          <label className="flex flex-col gap-1 text-sm">
            Nhà máy
            <select
              className={`${INPUT} w-auto`}
              value={factoryId}
              onChange={(e) => {
                setFactoryId(e.target.value);
                setQuery((q) => ({ ...q, page: 1 }));
              }}
            >
              <option value="">Tất cả</option>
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
