// Tab "Gợi ý" của Đề nghị mua (F08, UF-08, đặc tả 5.8): các cặp có lượng gợi ý > 0 tại ngày chốt (BR-25, BR-25a), lọc nhà máy, mức,
// tìm NL, sắp xếp, phân trang Tất cả / 50 / 20 / 10. Người có purchase-request.create chọn dòng (giữ khi đổi trang), sửa lượng, NCC,
// ngày cần rồi tạo; một dòng lỗi thì server không ghi dòng nào. Lượng gợi ý do server tính (kết quả vị thế), ở đây không tính lại.
import { useEffect, useMemo, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { listCatalog, listFactoryOptions, type Factory, type Supplier } from '../catalog/catalogApi';
import { LEVELS, listSnapshotDates } from '../position/positionApi';
import { formatDate, formatDoi, formatKg, LEVEL_LABEL, LevelBadge } from '../position/positionUi';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, BUTTON_PRIMARY, CARD, INPUT } from '../ui/styles';
import { createRequests, listSuggestions, type PurchaseRequest, type Suggestion } from './purchaseRequestApi';
import { errorText } from './RequestDialogs';

/** Dòng đang chọn: giá trị người dùng sửa (chuỗi, để gõ dở được). Khóa = nhà máy | nguyên liệu. */
interface Draft {
  row: Suggestion;
  qty: string;
  supplierId: string;
  needBy: string;
}
const keyOf = (r: Pick<Suggestion, 'factoryId' | 'materialId'>) => `${r.factoryId}|${r.materialId}`;
const draftOf = (row: Suggestion): Draft => ({ row, qty: String(row.suggestedKg), supplierId: row.supplierId === null ? '' : String(row.supplierId), needBy: row.needByDate });

export function SuggestionsTab({ canCreate, onCreated }: { canCreate: boolean; onCreated(created: PurchaseRequest[]): void }) {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'level', order: 'asc' });
  const [factoryId, setFactoryId] = useState('');
  const [level, setLevel] = useState('');
  const [snapshotDate, setSnapshotDate] = useState('');
  const [dates, setDates] = useState<string[]>([]);
  const [factories, setFactories] = useState<Factory[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [rows, setRows] = useState<Suggestion[]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<Map<string, Draft>>(new Map());
  const [busy, setBusy] = useState(false);

  const queryString = useMemo(() => toQueryString(query, { factoryId, level, snapshotDate }), [query, factoryId, level, snapshotDate]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listSnapshotDates().then(setDates).catch(() => setDates([]));
    // NCC để đổi nhà cung cấp của dòng; không tải được thì chỉ còn NCC điền sẵn.
    listCatalog('/suppliers', 'pageSize=all&sort=supplierName', undefined)
      .then((res) => setSuppliers(res.data.filter((s) => s.isActive)))
      .catch(() => setSuppliers([]));
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    listSuggestions(queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return;
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : 'Không tải được gợi ý mua');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [queryString, reloadKey]);

  function patch(row: Suggestion, change: Partial<Omit<Draft, 'row'>>) {
    setSelected((cur) => {
      const next = new Map(cur);
      const d = next.get(keyOf(row));
      if (d) next.set(keyOf(row), { ...d, ...change });
      return next;
    });
  }
  function toggle(row: Suggestion, on: boolean) {
    setCreateError(null);
    setSelected((cur) => {
      const next = new Map(cur);
      if (on) next.set(keyOf(row), cur.get(keyOf(row)) ?? draftOf(row));
      else next.delete(keyOf(row));
      return next;
    });
  }
  function selectPage() {
    setCreateError(null);
    setSelected((cur) => {
      const next = new Map(cur);
      for (const r of rows) if (!next.has(keyOf(r))) next.set(keyOf(r), draftOf(r));
      return next;
    });
  }

  async function create() {
    setCreateError(null);
    const drafts = [...selected.values()];
    const lines = drafts.map((d) => ({
      factoryId: d.row.factoryId,
      materialId: d.row.materialId,
      requestedQtyKg: Number(d.qty),
      supplierId: d.supplierId === '' ? null : Number(d.supplierId),
      needByDate: d.needBy === '' ? null : d.needBy,
    }));
    const badAt = lines.findIndex((l) => !Number.isInteger(l.requestedQtyKg) || l.requestedQtyKg <= 0);
    if (badAt >= 0) {
      const r = drafts[badAt].row;
      return setCreateError(`${r.factoryCode} · ${r.materialCode}: số kg phải là số nguyên lớn hơn 0`);
    }
    setBusy(true);
    try {
      const created = await createRequests(lines);
      setSelected(new Map());
      setReloadKey((k) => k + 1);
      onCreated(created);
    } catch (err) {
      const details = err instanceof ApiError ? err.details : [];
      // Lỗi theo dòng (lines[i].field) → gắn nhãn nhà máy · NL của dòng đó.
      const perLine = details
        .map((d) => {
          const m = /^lines\[(\d+)\]\.(\w+)$/.exec(d.field ?? '');
          const r = m ? drafts[Number(m[1])]?.row : undefined;
          return r ? `${r.factoryCode} · ${r.materialCode}: ${d.message}` : null;
        })
        .filter((s): s is string => s !== null);
      setCreateError(perLine.length > 0 ? `Không tạo đề nghị nào. ${perLine.join('; ')}` : errorText(err, 'Không tạo được đề nghị'));
    } finally {
      setBusy(false);
    }
  }

  const supplierOptions = (row: Suggestion) =>
    row.supplierId !== null && !suppliers.some((s) => s.supplierId === row.supplierId)
      ? [{ supplierId: row.supplierId, supplierName: row.supplierName ?? `NCC ${row.supplierId}` }, ...suppliers]
      : suppliers;

  const columns: Column<Suggestion>[] = [
    ...(canCreate
      ? [
          {
            key: 'pick',
            label: 'Chọn',
            render: (r: Suggestion) => (
              <input
                type="checkbox"
                aria-label={`Chọn ${r.factoryCode} ${r.materialCode}`}
                checked={selected.has(keyOf(r))}
                onChange={(e) => toggle(r, e.target.checked)}
              />
            ),
          } satisfies Column<Suggestion>,
        ]
      : []),
    { key: 'factoryCode', label: 'Nhà máy', sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (r) => r.materialCode },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (r) => r.materialName },
    { key: 'level', label: 'Mức', sortKey: 'level', render: (r) => <LevelBadge level={r.level} /> },
    { key: 'doi', label: 'DOI', sortKey: 'doi', render: (r) => formatDoi(r.doi), className: 'text-right' },
    { key: 'dailyKg', label: 'Tiêu hao/ngày (kg)', sortKey: 'dailyKg', render: (r) => formatKg(r.dailyKg), className: 'text-right' },
    { key: 'baseKg', label: 'Lượng BR-25 (kg)', sortKey: 'baseKg', render: (r) => `${formatKg(r.baseKg)} (${r.coverDays} ngày)`, className: 'text-right' },
    { key: 'poPendingKg', label: 'PO đang về (kg)', sortKey: 'poPendingKg', render: (r) => formatKg(r.poPendingKg), className: 'text-right' },
    { key: 'sentKg', label: 'Đang SENT (kg)', sortKey: 'sentKg', render: (r) => formatKg(r.sentKg), className: 'text-right' },
    { key: 'suggestedKg', label: 'Gợi ý (kg)', sortKey: 'suggestedKg', render: (r) => <strong>{formatKg(r.suggestedKg)}</strong>, className: 'text-right' },
    ...(canCreate
      ? [
          {
            key: 'qty',
            label: 'Lượng đề nghị (kg)',
            render: (r: Suggestion) => {
              const d = selected.get(keyOf(r));
              return (
                <input
                  className={`${INPUT} w-28 text-right`}
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  aria-label={`Lượng đề nghị ${r.factoryCode} ${r.materialCode}`}
                  disabled={!d}
                  value={d ? d.qty : ''}
                  onChange={(e) => patch(r, { qty: e.target.value })}
                />
              );
            },
          } satisfies Column<Suggestion>,
          {
            key: 'supplier',
            label: 'NCC',
            sortKey: 'supplierName',
            render: (r: Suggestion) => {
              const d = selected.get(keyOf(r));
              if (!d) return r.supplierName ?? <span className="text-slate-400">—</span>;
              return (
                <select className={`${INPUT} w-44`} aria-label={`NCC ${r.factoryCode} ${r.materialCode}`} value={d.supplierId} onChange={(e) => patch(r, { supplierId: e.target.value })}>
                  <option value="">Chưa chọn</option>
                  {supplierOptions(r).map((s) => (
                    <option key={s.supplierId} value={s.supplierId}>
                      {s.supplierName}
                    </option>
                  ))}
                </select>
              );
            },
          } satisfies Column<Suggestion>,
          {
            key: 'needBy',
            label: 'Ngày cần',
            sortKey: 'stockoutDate',
            render: (r: Suggestion) => {
              const d = selected.get(keyOf(r));
              if (!d) return formatDate(r.needByDate);
              return <input className={`${INPUT} w-36`} type="date" aria-label={`Ngày cần ${r.factoryCode} ${r.materialCode}`} value={d.needBy} onChange={(e) => patch(r, { needBy: e.target.value })} />;
            },
          } satisfies Column<Suggestion>,
        ]
      : [
          { key: 'supplier', label: 'NCC', sortKey: 'supplierName', render: (r: Suggestion) => r.supplierName ?? <span className="text-slate-400">—</span> },
          { key: 'needBy', label: 'Ngày cần', sortKey: 'stockoutDate', render: (r: Suggestion) => formatDate(r.needByDate) },
        ]),
  ];

  const selectClass = `${INPUT} w-auto`;
  const filterControls = (
    <>
      <label className="flex flex-col gap-1 text-sm">
        Ngày chốt
        <select
          className={selectClass}
          value={snapshotDate}
          onChange={(e) => {
            setSnapshotDate(e.target.value);
            setQuery((q) => ({ ...q, page: 1 }));
          }}
        >
          <option value="">Mới nhất</option>
          {dates.map((d) => (
            <option key={d} value={d}>
              {formatDate(d)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        Nhà máy
        <select
          className={selectClass}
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
      <label className="flex flex-col gap-1 text-sm">
        Mức
        <select
          className={selectClass}
          value={level}
          onChange={(e) => {
            setLevel(e.target.value);
            setQuery((q) => ({ ...q, page: 1 }));
          }}
        >
          <option value="">Tất cả</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {LEVEL_LABEL[l]}
            </option>
          ))}
        </select>
      </label>
    </>
  );

  const filtered = query.search.trim() !== '' || factoryId !== '' || level !== '';
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-slate-600 dark:text-slate-400">
        Gợi ý = số ngày tiêu hao theo mức (DOI &lt; ngưỡng nguy cấp: 10 ngày; đến ngưỡng cảnh báo: 8 ngày) trừ PO đang về và đề nghị đang SENT. Bằng 0 thì không hiện.
        {meta && rows[0] ? ` Ngày chốt ${formatDate(rows[0].snapshotDate)}.` : ''}
      </p>
      {canCreate && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BUTTON_PRIMARY} disabled={selected.size === 0 || busy} onClick={create}>
            {busy ? 'Đang tạo…' : `Tạo đề nghị (${selected.size})`}
          </button>
          <button type="button" className={BUTTON} disabled={rows.length === 0} onClick={selectPage}>
            Chọn các dòng của trang
          </button>
          <button type="button" className={BUTTON} disabled={selected.size === 0} onClick={() => setSelected(new Map())}>
            Bỏ chọn
          </button>
        </div>
      )}
      {createError && (
        <div role="alert" className={ALERT_ERROR}>
          {createError}
        </div>
      )}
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
          rowKey={keyOf}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder="Tìm mã hoặc tên nguyên liệu"
          emptyText={error ? 'Không tải được dữ liệu' : filtered ? 'Không có gợi ý nào khớp bộ lọc' : 'Không có cặp nào cần mua tại ngày chốt này'}
          filters={filterControls}
        />
      </div>
    </div>
  );
}
