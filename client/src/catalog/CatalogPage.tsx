// Màn hình "Danh mục" (F02a, plan TASK-B03): 4 tab chỉ xem Nhà máy, Nguyên liệu, Nhà cung cấp, Cặp theo dõi.
// Mỗi tab dùng bảng chung (phân trang Tất cả/50/20/10, sắp xếp, tìm, lọc); lọc, cắt trang, phạm vi nhà máy đều ở server.
// Tab đang mở giữ trên URL (?tab=). Sửa thuộc tính, bật/tắt cặp, ngưỡng, cấu hình chung là bước 9, chưa có ở đây.
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ApiError, type PageMeta } from '../api/client';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR, BUTTON, CARD, INPUT } from '../ui/styles';
import * as api from './catalogApi';
import type { CatalogLists, Factory, FactoryMaterial, Material, Supplier } from './catalogApi';

const TABS = [
  { key: 'factories', label: 'Nhà máy' },
  { key: 'materials', label: 'Nguyên liệu' },
  { key: 'suppliers', label: 'Nhà cung cấp' },
  { key: 'pairs', label: 'Cặp theo dõi' },
] as const;
type TabKey = (typeof TABS)[number]['key'];

const REGION_LABEL: Record<string, string> = { SOUTH: 'Miền Nam', NORTH: 'Miền Bắc', CENTRAL: 'Miền Trung' };
const SUPPLIER_TYPE_LABEL: Record<string, string> = { LOCAL: 'Trong nước', IMPORT: 'Nhập khẩu' };
const MATERIAL_GROUPS = ['Premix', 'Ngoài premix'];
// Quy ước số (đặc tả mục 9): dấu phẩy nhóm nghìn, dấu chấm thập phân, như nhau ở VI và EN.
const NUMBER = new Intl.NumberFormat('en-US');

type Filters = Record<string, string>;

interface ListState<T> {
  rows: T[];
  meta: PageMeta | null;
  loading: boolean;
  error: string | null;
  retry(): void;
}

/** Tải một danh sách theo query của bảng + bộ lọc; có trạng thái đang tải, lỗi, thử lại. */
function useCatalogList<P extends keyof CatalogLists>(path: P, query: TableQuery, filters: Filters): ListState<CatalogLists[P]> {
  const [rows, setRows] = useState<CatalogLists[P][]>([]);
  const [meta, setMeta] = useState<PageMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const queryString = useMemo(() => toQueryString(query, filters), [query, filters]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    api
      .listCatalog(path, queryString, controller.signal)
      .then((res) => {
        setRows(res.data);
        setMeta(res.meta ?? null);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 401) return; // AuthProvider đưa về trang đăng nhập
        setRows([]);
        setMeta(null);
        setError(err instanceof ApiError ? err.message : 'Không tải được danh sách');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [path, queryString, reloadKey]);

  const retry = useCallback(() => setReloadKey((k) => k + 1), []);
  return { rows, meta, loading, error, retry };
}

/** Trống vì chưa nạp Master Data hay vì bộ lọc không khớp. */
function emptyText(query: TableQuery, filters: Filters): string {
  const filtered = query.search.trim() !== '' || Object.values(filters).some((v) => v !== '');
  return filtered ? 'Không có dòng nào khớp bộ lọc' : 'Chưa có dữ liệu, hãy nạp Master Data';
}

function FilterSelect(props: { label: string; value: string; onChange(v: string): void; options: [string, string][] }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      {props.label}
      <select className={`${INPUT} w-auto`} value={props.value} onChange={(e) => props.onChange(e.target.value)}>
        <option value="">Tất cả</option>
        {props.options.map(([v, text]) => (
          <option key={v} value={v}>
            {text}
          </option>
        ))}
      </select>
    </label>
  );
}

function StatusBadge({ on, onText, offText }: { on: boolean; onText: string; offText: string }) {
  return (
    <span
      className={`rounded px-2 py-0.5 text-xs ${
        on ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
      }`}
    >
      {on ? onText : offText}
    </span>
  );
}

const dash = <span className="text-slate-400">—</span>;
const ACTIVE_OPTIONS: [string, string][] = [
  ['true', 'Đang dùng'],
  ['false', 'Ngưng dùng'],
];
const activeColumn = <T extends { isActive: boolean }>(sortable: boolean): Column<T> => ({
  key: 'isActive',
  label: 'Trạng thái',
  sortKey: sortable ? 'isActive' : undefined,
  render: (r) => <StatusBadge on={r.isActive} onText="Đang dùng" offText="Ngưng dùng" />,
});

/** Khung chung của một tab: thông báo lỗi + nút thử lại, rồi tới bảng. */
function CatalogTable<T>(props: {
  list: ListState<T>;
  columns: Column<T>[];
  rowKey(row: T): string | number;
  query: TableQuery;
  setQuery(q: TableQuery): void;
  filters: Filters;
  searchPlaceholder: string;
  filterControls: ReactNode;
}) {
  const { list } = props;
  return (
    <div className="flex flex-col gap-3">
      {list.error && (
        <div role="alert" className={`${ALERT_ERROR} flex flex-wrap items-center justify-between gap-2`}>
          <span>{list.error}</span>
          <button type="button" className={BUTTON} onClick={list.retry}>
            Thử lại
          </button>
        </div>
      )}
      <DataTable
        columns={props.columns}
        rows={list.rows}
        rowKey={props.rowKey}
        meta={list.meta}
        query={props.query}
        onQueryChange={props.setQuery}
        loading={list.loading}
        searchPlaceholder={props.searchPlaceholder}
        emptyText={list.error ? 'Không tải được dữ liệu' : emptyText(props.query, props.filters)}
        filters={props.filterControls}
      />
    </div>
  );
}

/** Đổi một bộ lọc thì về trang 1. */
function useFilters(initial: Filters, setQuery: (fn: (q: TableQuery) => TableQuery) => void) {
  const [filters, setFilters] = useState<Filters>(initial);
  const set = (key: string) => (value: string) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setQuery((q) => ({ ...q, page: 1 }));
  };
  return { filters, set };
}

function FactoriesTab() {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'factoryCode' });
  const { filters, set } = useFilters({ region: '', isActive: '' }, setQuery);
  const list = useCatalogList('/factories', query, filters);
  const columns: Column<Factory>[] = [
    { key: 'factoryCode', label: 'Mã nhà máy', sortKey: 'factoryCode', render: (f) => <span className="font-medium">{f.factoryCode}</span> },
    { key: 'warehouseCode', label: 'Mã kho', sortKey: 'warehouseCode', render: (f) => f.warehouseCode },
    { key: 'factoryName', label: 'Tên', sortKey: 'factoryName', render: (f) => f.factoryName ?? dash },
    { key: 'region', label: 'Vùng', sortKey: 'region', render: (f) => REGION_LABEL[f.region] ?? f.region },
    { key: 'plantType', label: 'Loại', sortKey: 'plantType', render: (f) => f.plantType ?? dash },
    activeColumn<Factory>(true),
  ];
  return (
    <CatalogTable
      list={list}
      columns={columns}
      rowKey={(f) => f.factoryId}
      query={query}
      setQuery={setQuery}
      filters={filters}
      searchPlaceholder="Mã nhà máy, mã kho, tên"
      filterControls={
        <>
          <FilterSelect label="Vùng" value={filters.region} onChange={set('region')} options={Object.entries(REGION_LABEL)} />
          <FilterSelect label="Trạng thái" value={filters.isActive} onChange={set('isActive')} options={ACTIVE_OPTIONS} />
        </>
      }
    />
  );
}

function useCategories() {
  const [categories, setCategories] = useState<string[]>([]);
  useEffect(() => {
    api.listMaterialCategories().then(setCategories, () => setCategories([]));
  }, []);
  return categories;
}

function MaterialsTab() {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'materialCode' });
  const { filters, set } = useFilters({ category: '', materialGroup: '', isActive: '' }, setQuery);
  const list = useCatalogList('/materials', query, filters);
  const categories = useCategories();
  const columns: Column<Material>[] = [
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (m) => <span className="font-medium">{m.materialCode}</span> },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (m) => m.materialName },
    { key: 'category', label: 'Category', sortKey: 'category', render: (m) => m.category },
    { key: 'materialGroup', label: 'Nhóm', sortKey: 'materialGroup', render: (m) => m.materialGroup },
    { key: 'packingSpec', label: 'Quy cách', render: (m) => m.packingSpec ?? dash },
    { key: 'bagKg', label: 'Bao (kg)', className: 'text-right', render: (m) => (m.bagKg === null ? 'Xá' : NUMBER.format(m.bagKg)) },
    { key: 'itemType', label: 'Loại hàng', render: (m) => m.itemType ?? dash },
    { key: 'pic', label: 'PIC', render: (m) => m.pic ?? dash },
    { key: 'displayDecimals', label: 'Số lẻ', className: 'text-right', render: (m) => m.displayDecimals },
    activeColumn<Material>(true),
  ];
  return (
    <CatalogTable
      list={list}
      columns={columns}
      rowKey={(m) => m.materialId}
      query={query}
      setQuery={setQuery}
      filters={filters}
      searchPlaceholder="Mã, tên nguyên liệu"
      filterControls={
        <>
          <FilterSelect label="Category" value={filters.category} onChange={set('category')} options={categories.map((c) => [c, c])} />
          <FilterSelect label="Nhóm" value={filters.materialGroup} onChange={set('materialGroup')} options={MATERIAL_GROUPS.map((g) => [g, g])} />
          <FilterSelect label="Trạng thái" value={filters.isActive} onChange={set('isActive')} options={ACTIVE_OPTIONS} />
        </>
      }
    />
  );
}

function SuppliersTab() {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'supplierCode' });
  const { filters, set } = useFilters({ supplierType: '', isActive: '' }, setQuery);
  const list = useCatalogList('/suppliers', query, filters);
  const columns: Column<Supplier>[] = [
    { key: 'supplierCode', label: 'Mã NCC', sortKey: 'supplierCode', render: (s) => <span className="font-medium">{s.supplierCode}</span> },
    { key: 'supplierName', label: 'Tên nhà cung cấp', sortKey: 'supplierName', render: (s) => s.supplierName },
    { key: 'vendorGroup', label: 'Vendor Group', render: (s) => s.vendorGroup ?? dash },
    { key: 'country', label: 'Quốc gia', render: (s) => s.country ?? dash },
    { key: 'supplierType', label: 'Loại', sortKey: 'supplierType', render: (s) => SUPPLIER_TYPE_LABEL[s.supplierType] ?? s.supplierType },
    {
      key: 'leadTimeDays',
      label: 'Lead time (ngày)',
      sortKey: 'leadTimeDays',
      className: 'text-right',
      render: (s) => (s.leadTimeDays === null ? <span className="text-slate-400">Chưa có</span> : s.leadTimeDays),
    },
    activeColumn<Supplier>(true),
  ];
  return (
    <CatalogTable
      list={list}
      columns={columns}
      rowKey={(s) => s.supplierId}
      query={query}
      setQuery={setQuery}
      filters={filters}
      searchPlaceholder="Mã, tên, Vendor Group, quốc gia"
      filterControls={
        <>
          <FilterSelect label="Loại" value={filters.supplierType} onChange={set('supplierType')} options={Object.entries(SUPPLIER_TYPE_LABEL)} />
          <FilterSelect label="Trạng thái" value={filters.isActive} onChange={set('isActive')} options={ACTIVE_OPTIONS} />
        </>
      }
    />
  );
}

function PairsTab() {
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'factoryCode' });
  const { filters, set } = useFilters({ factoryId: '', category: '', materialGroup: '', isTracked: '', isActive: '' }, setQuery);
  const list = useCatalogList('/factory-materials', query, filters);
  const categories = useCategories();
  const [factories, setFactories] = useState<Factory[]>([]);
  useEffect(() => {
    api.listFactoryOptions().then(setFactories, () => setFactories([]));
  }, []);
  const columns: Column<FactoryMaterial>[] = [
    {
      key: 'factoryCode',
      label: 'Nhà máy',
      sortKey: 'factoryCode',
      render: (p) => (
        <div>
          <span className="font-medium">{p.factoryCode}</span>
          {p.factoryName && <div className="text-xs text-slate-500 dark:text-slate-400">{p.factoryName}</div>}
        </div>
      ),
    },
    { key: 'materialCode', label: 'Mã NL', sortKey: 'materialCode', render: (p) => p.materialCode },
    { key: 'materialName', label: 'Tên nguyên liệu', sortKey: 'materialName', render: (p) => p.materialName },
    { key: 'category', label: 'Category', sortKey: 'category', render: (p) => p.category },
    { key: 'materialGroup', label: 'Nhóm', render: (p) => p.materialGroup },
    {
      key: 'isTracked',
      label: 'Theo dõi',
      sortKey: 'isTracked',
      render: (p) => <StatusBadge on={p.isTracked} onText="Đang theo dõi" offText="Đã tắt" />,
    },
    activeColumn<FactoryMaterial>(false),
  ];
  return (
    <CatalogTable
      list={list}
      columns={columns}
      rowKey={(p) => `${p.factoryId}-${p.materialId}`}
      query={query}
      setQuery={setQuery}
      filters={filters}
      searchPlaceholder="Mã nhà máy, mã, tên nguyên liệu"
      filterControls={
        <>
          <FilterSelect label="Nhà máy" value={filters.factoryId} onChange={set('factoryId')} options={factories.map((f) => [String(f.factoryId), f.factoryCode])} />
          <FilterSelect label="Category" value={filters.category} onChange={set('category')} options={categories.map((c) => [c, c])} />
          <FilterSelect label="Nhóm" value={filters.materialGroup} onChange={set('materialGroup')} options={MATERIAL_GROUPS.map((g) => [g, g])} />
          <FilterSelect
            label="Theo dõi"
            value={filters.isTracked}
            onChange={set('isTracked')}
            options={[
              ['true', 'Đang theo dõi'],
              ['false', 'Đã tắt'],
            ]}
          />
          <FilterSelect label="Trạng thái" value={filters.isActive} onChange={set('isActive')} options={ACTIVE_OPTIONS} />
        </>
      }
    />
  );
}

const TAB_CONTENT: Record<TabKey, () => ReactNode> = {
  factories: () => <FactoriesTab />,
  materials: () => <MaterialsTab />,
  suppliers: () => <SuppliersTab />,
  pairs: () => <PairsTab />,
};

export function CatalogPage() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tab');
  const tab: TabKey = TABS.some((t) => t.key === requested) ? (requested as TabKey) : 'factories';

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold">Danh mục</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">Lấy từ Master Data, chỉ xem trên web.</p>
      </div>
      <div role="tablist" aria-label="Danh mục" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={active}
              className={`-mb-px border-b-2 px-3 py-2 text-sm ${
                active ? 'border-sky-600 font-semibold text-sky-700 dark:text-sky-400' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              }`}
              onClick={() => setParams({ tab: t.key })}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" className={`${CARD} p-4`}>
        {/* key: đổi tab thì bảng, bộ lọc của tab mới bắt đầu lại từ đầu. */}
        <div key={tab}>{TAB_CONTENT[tab]()}</div>
      </div>
    </section>
  );
}
