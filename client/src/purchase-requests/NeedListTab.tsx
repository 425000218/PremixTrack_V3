// Tab "Danh sách cần mua" của Đề nghị mua (F08b, US-SUP-10, đặc tả 5.9): lọc trạng thái, nhà máy; tìm mã, tên NL, mã nhà máy; sắp xếp;
// phân trang Tất cả / 50 / 20 / 10. Người có purchase-need.edit đổi trạng thái dòng CHỜ sang ĐÃ CHUYỂN hoặc BỎ (trạng thái cuối).
// "Đã chuyển" chỉ là nhãn: hệ thống KHÔNG tự tạo đề nghị mua. Lượng thiếu do server tính tới hết 28 ngày dự phóng + mức an toàn (Q-027).
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { listFactoryOptions, type Factory } from '../catalog/catalogApi';
import { formatDate } from '../position/positionUi';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { Dialog } from '../ui/Dialog';
import { ALERT_ERROR, BUTTON, BUTTON_DANGER, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { changeNeedStatus, listNeeds, NEED_STATUSES, NEED_STATUS_LABEL, type NeedStatus, type NeedTargetStatus, type PurchaseNeed } from './purchaseNeedApi';
import { errorText } from './RequestDialogs';

const NUMBER = new Intl.NumberFormat('en-US');
const STATUS_CLASS: Record<NeedStatus, string> = {
  WAITING: 'bg-amber-50 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300',
  CONVERTED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
  DROPPED: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200',
};

export function NeedListTab({ canEdit, reloadToken, onNotice }: { canEdit: boolean; reloadToken: number; onNotice(message: string): void }) {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'createdAt', order: 'desc' });
  const [status, setStatus] = useState('');
  const [factoryId, setFactoryId] = useState('');
  const [factories, setFactories] = useState<Factory[]>([]);
  const [rows, setRows] = useState<PurchaseNeed[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [changing, setChanging] = useState<PurchaseNeed | null>(null);

  const queryString = useMemo(() => toQueryString(query, { status, factoryId }), [query, status, factoryId]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listNeeds(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : 'Không tải được danh sách cần mua');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey, reloadToken]);

  const columns: Column<PurchaseNeed>[] = [
    { key: 'factoryCode', label: 'Nhà máy', sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'shortageKg', label: 'Lượng thiếu (kg)', sortKey: 'shortageKg', render: (r) => NUMBER.format(r.shortageKg), className: 'text-right' },
    { key: 'snapshotDate', label: 'Ngày chốt', sortKey: 'snapshotDate', render: (r) => formatDate(r.snapshotDate) },
    {
      key: 'status',
      label: 'Trạng thái',
      sortKey: 'status',
      render: (r) => <span className={`whitespace-nowrap rounded px-2 py-0.5 text-xs ${STATUS_CLASS[r.needStatus]}`}>{NEED_STATUS_LABEL[r.needStatus]}</span>,
    },
    { key: 'createdByName', label: 'Người thêm', render: (r) => r.createdByName },
    { key: 'createdAt', label: 'Thời điểm', sortKey: 'createdAt', render: (r) => formatDate(r.createdAt.slice(0, 10)) },
    ...(canEdit
      ? [
          {
            key: 'actions',
            label: '',
            render: (r: PurchaseNeed) =>
              r.needStatus === 'WAITING' ? (
                <button type="button" className={BUTTON} onClick={() => setChanging(r)}>
                  Đổi trạng thái
                </button>
              ) : null,
          } satisfies Column<PurchaseNeed>,
        ]
      : []),
  ];

  const selectClass = `${INPUT} w-auto`;
  const resetPage = () => setQuery((q) => ({ ...q, page: 1 }));
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        Trạng thái
        <select className={selectClass} value={status} onChange={(e) => { setStatus(e.target.value); resetPage(); }}>
          <option value="">Tất cả</option>
          {NEED_STATUSES.map((s) => (
            <option key={s} value={s}>
              {NEED_STATUS_LABEL[s]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nhà máy
        <select className={selectClass} value={factoryId} onChange={(e) => { setFactoryId(e.target.value); resetPage(); }}>
          <option value="">Tất cả</option>
          {factories.map((f) => (
            <option key={f.factoryId} value={f.factoryId}>
              {f.factoryCode}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || status !== '' || factoryId !== '';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Cặp thiếu nguồn ghi từ nút "Đưa vào danh sách cần mua" ở Kế hoạch giao. Lượng thiếu tính tới hết 28 ngày dự phóng + mức an toàn tại ngày chốt ghi trong
        bảng. "Đã chuyển" chỉ là nhãn: hệ thống không tự tạo đề nghị mua.
      </p>
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error}</span>
          <button type="button" className={BUTTON} onClick={() => setReloadKey((k) => k + 1)}>
            Thử lại
          </button>
        </div>
      )}
      <div className={CARD}>
        <DataTable
          columns={columns}
          rows={rows}
          rowKey={(r) => r.needId}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder="Tìm mã hoặc tên NL, mã nhà máy"
          emptyText={error ? 'Không tải được dữ liệu' : filtered ? 'Không có dòng nào khớp bộ lọc' : 'Chưa có cặp nào trong danh sách cần mua'}
          filters={filterControls}
        />
      </div>
      {changing && (
        <ChangeNeedDialog
          need={changing}
          onClose={() => setChanging(null)}
          onSaved={(n) => {
            setChanging(null);
            onNotice(`Đã đổi ${n.factoryCode} · ${n.materialCode} sang "${NEED_STATUS_LABEL[n.needStatus]}"`);
            setReloadKey((k) => k + 1);
          }}
        />
      )}
    </div>
  );
}

function ChangeNeedDialog({ need, onClose, onSaved }: { need: PurchaseNeed; onClose(): void; onSaved(need: PurchaseNeed): void }) {
  const [status, setStatus] = useState<NeedTargetStatus>('CONVERTED');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: { preventDefault(): void }) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      onSaved(await changeNeedStatus(need.needId, status));
    } catch (err) {
      setError(errorText(err, 'Không đổi được trạng thái'));
    } finally {
      setBusy(false);
    }
  }

  const dropping = status === 'DROPPED';
  return (
    <Dialog title="Đổi trạng thái dòng cần mua" onClose={onClose}>
      <form className="flex flex-col gap-3" onSubmit={submit}>
        <p className="text-sm">
          <strong>{need.factoryCode}</strong> · {need.materialCode} — {need.materialName}: thiếu <strong>{NUMBER.format(need.shortageKg)} kg</strong>
        </p>
        <fieldset className="flex flex-col gap-2 text-sm">
          <legend className="mb-1">Chuyển sang</legend>
          <label className="flex items-center gap-2">
            <input type="radio" name="need-status" value="CONVERTED" checked={status === 'CONVERTED'} onChange={() => setStatus('CONVERTED')} />
            Đã chuyển (đã đưa sang mua hoặc tạo đề nghị)
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="need-status" value="DROPPED" checked={status === 'DROPPED'} onChange={() => setStatus('DROPPED')} />
            Bỏ
          </label>
        </fieldset>
        {dropping && (
          <p role="alert" className="rounded bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:bg-amber-900/30 dark:text-amber-200">
            Bỏ dòng cần mua này? Trạng thái cuối, không đổi lại được (có thể thêm lại cặp từ Kế hoạch giao).
          </p>
        )}
        <p className="text-xs text-slate-600 dark:text-slate-400">Đã chuyển và Bỏ là trạng thái cuối; hệ thống không tự tạo đề nghị mua.</p>
        {error && (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" className={BUTTON} onClick={onClose}>
            Đóng
          </button>
          <button type="submit" className={dropping ? BUTTON_DANGER : BUTTON_PRIMARY} disabled={busy}>
            {busy ? 'Đang lưu…' : dropping ? 'Xác nhận bỏ' : 'Lưu'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
