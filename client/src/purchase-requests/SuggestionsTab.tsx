// Tab "Gợi ý" của Đề nghị mua (F08, UF-08, đặc tả 5.8): các cặp có lượng gợi ý > 0 tại ngày chốt (BR-25, BR-25a), lọc nhà máy, mức,
// tìm NL, sắp xếp, phân trang Tất cả / 50 / 20 / 10. Người có purchase-request.create chọn dòng (giữ khi đổi trang), sửa lượng, NCC,
// ngày cần rồi tạo; một dòng lỗi thì server không ghi dòng nào. Lượng gợi ý do server tính (kết quả vị thế), ở đây không tính lại.
// Chữ qua t, số và ngày qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, type PageMeta } from '../api/client';
import { listCatalogOptions, listFactoryOptions, type Factory, type Supplier } from '../catalog/catalogApi';
import { LEVELS, listSnapshotDates } from '../position/positionApi';
import { levelLabel, LevelBadge, MATERIAL_CELL_WIDTH, MaterialCell, useDisplay } from '../position/positionUi';
import { countActiveFilters } from '../ui/filterCount';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR } from '../ui/styles';
import { SupplierLabel } from '../ui/SupplierLabel';
import { supplierLabelText } from '../ui/supplierNames';
import { held, heldError, heldLoadError, type Held } from './heldMessage';
import { createRequests, listSuggestions, type CreatedPurchaseRequest, type Suggestion } from './purchaseRequestApi';
import { Button } from '../ui/Button';
import { ConfirmCreateDialog } from './ConfirmCreateDialog';
import type { SummaryLine } from './createSummary';
import { Field, Input, Select } from '../ui/Field';
import { Drawer } from '../ui/Drawer';
import { PairLink, SuggestionDetail } from './DetailPanels';
import { HelpButton, HelpPanel, useHelp } from '../ui/help/HelpToggle';
import { DateInput } from '../ui/DateInput';

/** Dòng đang chọn: giá trị người dùng sửa (chuỗi, để gõ dở được). Khóa = nhà máy | nguyên liệu. */
interface Draft {
  row: Suggestion;
  qty: string;
  supplierId: string;
  needBy: string;
}
const keyOf = (r: Pick<Suggestion, 'factoryId' | 'materialId'>) => `${r.factoryId}|${r.materialId}`;
const draftOf = (row: Suggestion): Draft => ({ row, qty: String(row.suggestedKg), supplierId: row.supplierId === null ? '' : String(row.supplierId), needBy: row.needByDate });
const whereOf = (r: Pick<Suggestion, 'factoryCode' | 'materialCode'>) => `${r.factoryCode} ${r.materialCode}`;

export function SuggestionsTab({ canCreate, onCreated }: { canCreate: boolean; onCreated(created: CreatedPurchaseRequest[]): void }) {
  const { t, fmt, kg, doi, date } = useDisplay();
  const pr = t.purchaseRequests;
  const help = useHelp('purchase.suggestions');
  const sg = pr.suggestions;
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
  const [error, setError] = useState<Held | null>(null);
  const [createError, setCreateError] = useState<Held | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [selected, setSelected] = useState<Map<string, Draft>>(new Map());
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [detail, setDetail] = useState<Suggestion | null>(null); // dòng đang mở ở panel chi tiết
  const tableRef = useRef<HTMLDivElement>(null);

  const queryString = useMemo(() => toQueryString(query, { factoryId, level, snapshotDate }), [query, factoryId, level, snapshotDate]);

  useEffect(() => {
    listFactoryOptions().then(setFactories).catch(() => setFactories([]));
    listSnapshotDates().then(setDates).catch(() => setDates([]));
    // NCC để đổi nhà cung cấp của dòng; không tải được thì chỉ còn NCC điền sẵn.
    listCatalogOptions('/suppliers', 'pageSize=all&sort=supplierName', undefined)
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
        setError(heldLoadError(err, (m) => m.purchaseRequests.suggestions.loadError));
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
  /** Nút "Dùng số này": chọn dòng và điền số server trả vào ô Số lượng; các ô đã sửa khác giữ nguyên. */
  function fillShortage(row: Suggestion, shortageKg: number) {
    setCreateError(null);
    setSelected((cur) => new Map(cur).set(keyOf(row), { ...(cur.get(keyOf(row)) ?? draftOf(row)), qty: String(shortageKg) }));
  }
  function selectPage() {
    setCreateError(null);
    setSelected((cur) => {
      const next = new Map(cur);
      for (const r of rows) if (!next.has(keyOf(r))) next.set(keyOf(r), draftOf(r));
      return next;
    });
  }

  /** Bấm "Tạo đề nghị": kiểm số kg rồi mở hộp xác nhận; CHƯA gọi API (AC-SUP-07.5). */
  function openConfirm() {
    setCreateError(null);
    const drafts = [...selected.values()];
    const badAt = drafts.findIndex((d) => !Number.isInteger(Number(d.qty)) || Number(d.qty) <= 0 || d.qty.trim() === '');
    if (badAt >= 0) {
      const r = drafts[badAt].row;
      const where = `${r.factoryCode} · ${r.materialCode}`;
      return setCreateError(held((m) => m.purchaseRequests.suggestions.badQty(where)));
    }
    setConfirming(true);
  }

  const supplierNameOf = (d: Draft) => (d.supplierId === '' ? null : (suppliers.find((s) => String(s.supplierId) === d.supplierId)?.supplierName ?? d.row.supplierName ?? sg.supplierFallback(Number(d.supplierId))));
  const summaryLines: SummaryLine[] = [...selected.values()].map((d) => ({
    factoryCode: d.row.factoryCode,
    materialCode: d.row.materialCode,
    materialName: d.row.materialName,
    qtyKg: Number(d.qty),
    supplierName: supplierNameOf(d),
  }));

  /** Chỉ chạy khi bấm "Xác nhận tạo" trong hộp xác nhận. */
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
      setCreateError(
        perLine.length > 0 ? held((m) => m.purchaseRequests.suggestions.noneCreated(perLine.join('; '))) : heldError(err, (m) => m.purchaseRequests.suggestions.createError),
      );
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const supplierOptions = (row: Suggestion) =>
    row.supplierId !== null && !suppliers.some((s) => s.supplierId === row.supplierId)
      ? [{ supplierId: row.supplierId, supplierName: row.supplierName ?? sg.supplierFallback(row.supplierId), shortName: row.supplierShortName }, ...suppliers]
      : suppliers;

  const columns: Column<Suggestion>[] = [
    ...(canCreate
      ? [
          {
            key: 'pick',
            pin: 44,
            label: pr.choose,
            render: (r: Suggestion) => (
              <label className="flex size-6 items-center justify-center max-md:-m-2 max-md:size-10">
                <input type="checkbox" className="size-4 accent-primary" aria-label={pr.chooseRow(whereOf(r))} checked={selected.has(keyOf(r))} onChange={(e) => toggle(r, e.target.checked)} />
              </label>
            ),
          } satisfies Column<Suggestion>,
        ]
      : []),
    {
      key: 'materialCode',
      label: pr.col.materialCode,
      sortKey: 'materialCode',
      altSorts: [
        { sortKey: 'materialName', label: pr.col.materialNameShort },
        { sortKey: 'factoryCode', label: pr.col.factory },
      ],
      render: (r) => <MaterialCell name={r.materialName} code={r.materialCode} factory={r.factoryCode} factoryLabel={pr.col.factory} />,
      pin: MATERIAL_CELL_WIDTH,
    },
    { key: 'level', label: pr.filter.level, sortKey: 'level', render: (r) => <LevelBadge level={r.level} />, locked: true, className: 'whitespace-nowrap' },
    { key: 'doi', label: sg.col.doi, sortKey: 'doi', render: (r) => doi(r.doi), className: 'text-right whitespace-nowrap', minor: true, defaultHidden: true },
    { key: 'dailyKg', label: sg.col.daily, sortKey: 'dailyKg', render: (r) => kg(r.dailyKg), className: 'text-right whitespace-nowrap', minor: true, defaultHidden: true },
    { key: 'baseKg', label: sg.col.base, sortKey: 'baseKg', render: (r) => (
        <div className="flex flex-col leading-tight">
          <span className="whitespace-nowrap">{kg(r.baseKg)}</span>
          <span className="whitespace-nowrap text-xs text-fg-muted">{sg.col.coverCell(r.coverDays)}</span>
        </div>
      ), className: 'text-right' },
    { key: 'poPendingKg', label: sg.col.poPending, sortKey: 'poPendingKg', render: (r) => kg(r.poPendingKg), className: 'text-right whitespace-nowrap', minor: true, defaultHidden: true },
    { key: 'sentKg', label: sg.col.sent, sortKey: 'sentKg', render: (r) => kg(r.sentKg), className: 'text-right whitespace-nowrap', minor: true, defaultHidden: true },
    { key: 'suggestedKg', label: sg.col.suggested, sortKey: 'suggestedKg', render: (r) => <strong className="whitespace-nowrap">{kg(r.suggestedKg)}</strong>, className: 'text-right' },
    {
      key: 'sourceShortageKg',
      label: sg.col.shortage28,
      label2: sg.col.shortage28Line2,
      sortKey: 'sourceShortageKg',
      render: (r) => {
        const shortageKg = r.sourceShortageKg;
        if (shortageKg === null) return <span className="text-fg-muted">{t.position.dash}</span>;
        return (
          <span className="inline-flex flex-col items-end gap-1">
            <span className="whitespace-nowrap text-warning">{kg(shortageKg)}</span>
            {canCreate && (
              <Button size="sm" className="whitespace-nowrap px-1.5! text-xs!" title={sg.useShortageTip} aria-label={sg.useShortageAria(whereOf(r))} onClick={() => fillShortage(r, shortageKg)}>
                {sg.useShortage}
              </Button>
            )}
          </span>
        );
      },
      className: 'text-right',
    },
    ...(canCreate
      ? [
          {
            key: 'qty',
            locked: true,
            label: sg.col.qty,
            render: (r: Suggestion) => {
              const d = selected.get(keyOf(r));
              return (
                <Input
                  className="w-20! text-right"
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  aria-label={sg.qtyAria(whereOf(r))}
                  disabled={!d}
                  value={d ? d.qty : ''}
                  onChange={(e) => patch(r, { qty: e.target.value })}
                />
              );
            },
          } satisfies Column<Suggestion>,
          {
            key: 'supplier',
            locked: true,
            className: 'min-w-20',
            label: pr.col.supplier,
            sortKey: 'supplierName',
            render: (r: Suggestion) => {
              const d = selected.get(keyOf(r));
              if (!d) return r.supplierName ? <SupplierLabel name={r.supplierName} shortName={r.supplierShortName} className="line-clamp-2" /> : <span className="text-fg-muted">—</span>;
              return (
                <Select className="w-32!" aria-label={sg.supplierAria(whereOf(r))} value={d.supplierId} onChange={(e) => patch(r, { supplierId: e.target.value })}>
                  <option value="">{sg.notChosen}</option>
                  {supplierOptions(r).map((s) => (
                    <option key={s.supplierId} value={s.supplierId}>
                      {supplierLabelText({ name: s.supplierName, shortName: s.shortName })}
                    </option>
                  ))}
                </Select>
              );
            },
          } satisfies Column<Suggestion>,
          {
            key: 'needBy',
            locked: true,
            label: sg.col.needBy,
            sortKey: 'stockoutDate',
            render: (r: Suggestion) => {
              const d = selected.get(keyOf(r));
              if (!d) return date(r.needByDate);
              return <DateInput className="w-32!" aria-label={sg.needByAria(whereOf(r))} value={d.needBy} onChange={(value) => patch(r, { needBy: value })} />;
            },
          } satisfies Column<Suggestion>,
        ]
      : [
          { key: 'supplier', label: pr.col.supplier, sortKey: 'supplierName', render: (r: Suggestion) => (r.supplierName ? <SupplierLabel name={r.supplierName} shortName={r.supplierShortName} className="line-clamp-2" /> : <span className="text-fg-muted">—</span>), className: 'min-w-20' },
          { key: 'needBy', label: sg.col.needBy, sortKey: 'stockoutDate', render: (r: Suggestion) => date(r.needByDate), className: 'whitespace-nowrap' },
        ]),
  ];

  const filterControls = (
    <>
      <Field label={pr.filter.snapshotDate}>
        {(c) => (
          <Select
            {...c}
            value={snapshotDate}
            onChange={(e) => {
              setSnapshotDate(e.target.value);
              setQuery((q) => ({ ...q, page: 1 }));
            }}
          >
            <option value="">{pr.filter.latest}</option>
            {dates.map((d) => (
              <option key={d} value={d}>
                {date(d)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={pr.filter.factory}>
        {(c) => (
          <Select
            {...c}
            value={factoryId}
            onChange={(e) => {
              setFactoryId(e.target.value);
              setQuery((q) => ({ ...q, page: 1 }));
            }}
          >
            <option value="">{t.common.table.all}</option>
            {factories.map((f) => (
              <option key={f.factoryId} value={f.factoryId}>
                {f.factoryCode}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <Field label={pr.filter.level}>
        {(c) => (
          <Select
            {...c}
            value={level}
            onChange={(e) => {
              setLevel(e.target.value);
              setQuery((q) => ({ ...q, page: 1 }));
            }}
          >
            <option value="">{t.common.table.all}</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {levelLabel(t, l)}
              </option>
            ))}
          </Select>
        )}
      </Field>
    </>
  );

  const filtered = query.search.trim() !== '' || factoryId !== '' || level !== '';
  return (
    <div className="flex flex-col gap-3">
      {/* UI-10: nút chọn, ngày chốt và "Cách tính" chung một hàng; câu giải thích ẩn tới khi bấm (AC-ALL-07.22). */}
      <div className="flex flex-wrap items-center gap-2">
        {canCreate && (
          <>
            <Button variant="primary" disabled={selected.size === 0 || busy} onClick={openConfirm}>{busy ? sg.creating : sg.create(fmt.int(selected.size))}</Button>
            <Button disabled={rows.length === 0} onClick={selectPage}>{pr.selectPage}</Button>
            <Button disabled={selected.size === 0} onClick={() => setSelected(new Map())}>{pr.clearSelection}</Button>
          </>
        )}
        <span className="ml-auto flex flex-wrap items-center justify-end gap-x-2">
          {meta && rows[0] && <span className="text-xs text-fg-muted">{sg.snapshotNote(date(rows[0].snapshotDate)).trim()}</span>}
          <HelpButton help={help} kind="calc" />
        </span>
        <HelpPanel help={help} lines={[sg.help, sg.shortageHelp]} className="basis-full" />
      </div>
      {createError && (
        <div role="alert" className={ALERT_ERROR}>
          {createError.msg(t)}
        </div>
      )}
      {error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{error.msg(t)}</span>
          <Button onClick={() => setReloadKey((k) => k + 1)}>{pr.retry}</Button>
        </div>
      )}
      <div ref={tableRef}>
      <DataTable
          toolbarCard
          activeFilterCount={countActiveFilters({ search: query.search.trim(), factoryId, level, snapshotDate }, ['search'])}
          columns={columns}
          rows={rows}
          wrap
          columnsId="purchase-suggestions"
          rowKey={keyOf}
          meta={meta}
          query={query}
          onQueryChange={setQuery}
          loading={loading}
          searchPlaceholder={sg.searchPlaceholder}
          emptyText={error ? pr.emptyError : filtered ? sg.emptyFiltered : sg.empty}
          filters={filterControls}
          onRowClick={(r: Suggestion) => setDetail(r)}
          selectedKey={detail ? keyOf(detail) : null}
        />
      </div>
      {detail && (
        <Drawer
          title={pr.detail.suggestionTitle(whereOf(detail))}
          subtitle={detail.materialName}
          size="md"
          onClose={() => setDetail(null)}
          restoreFocus={() => tableRef.current?.querySelector<HTMLElement>(`tr[data-row-key="${keyOf(detail)}"]`)}
          footer={<PairLink row={detail} />}
        >
          <SuggestionDetail row={detail} />
        </Drawer>
      )}
      {confirming && <ConfirmCreateDialog lines={summaryLines} busy={busy} onCancel={() => setConfirming(false)} onConfirm={create} />}
    </div>
  );
}
