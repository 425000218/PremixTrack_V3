// Repository giả cho test service và e2e của F02a (danh mục chỉ xem, plan TASK-B03). Lọc, tìm, sắp xếp, cắt trang
// trong bộ nhớ theo đúng ý nghĩa tham số của SP (usp_Material_List, usp_Supplier_List, usp_FactoryMaterial_List), để test
// kiểm được controller truyền đúng bộ lọc. Phạm vi nhà máy: @OnlyUserID → chỉ cặp của nhà máy được gán. Dữ liệu ảo (BR-30).
import type {
  CatalogRepository,
  FactoryMaterial,
  FactoryMaterialListFilter,
  Material,
  MaterialListFilter,
  Supplier,
  SupplierListFilter,
} from '../../src/modules/master-data/ports.js';

type Key = string | number | boolean | null;

function window<T>(rows: T[], filter: { order: 'asc' | 'desc'; offset: number; limit: number | null }, key: (r: T) => Key, tie: (r: T) => string) {
  const norm = (v: Key) => (typeof v === 'boolean' ? Number(v) : v ?? '');
  const sorted = [...rows].sort((a, b) => {
    const ka = norm(key(a));
    const kb = norm(key(b));
    const c = ka < kb ? -1 : ka > kb ? 1 : 0;
    return (filter.order === 'desc' ? -c : c) || tie(a).localeCompare(tie(b));
  });
  const items = filter.limit === null ? sorted.slice(filter.offset) : sorted.slice(filter.offset, filter.offset + filter.limit);
  return { items, totalItems: rows.length };
}

const contains = (term: string | undefined, ...values: (string | null)[]) =>
  !term || values.some((v) => (v ?? '').toLowerCase().includes(term.toLowerCase()));

export class FakeCatalogRepository implements CatalogRepository {
  readonly materialFilters: MaterialListFilter[] = [];
  readonly supplierFilters: SupplierListFilter[] = [];
  readonly pairFilters: FactoryMaterialListFilter[] = [];

  constructor(
    readonly materials: Material[],
    readonly suppliers: Supplier[],
    readonly pairs: FactoryMaterial[],
    /** Nhà máy gán theo UserID (sys_User_Factory). */
    private readonly assigned: (userId: number) => number[],
  ) {}

  async listMaterials(filter: MaterialListFilter) {
    this.materialFilters.push(filter);
    const rows = this.materials.filter(
      (m) =>
        (filter.category === undefined || m.category === filter.category) &&
        (filter.materialGroup === undefined || m.materialGroup === filter.materialGroup) &&
        (filter.isActive === undefined || m.isActive === filter.isActive) &&
        contains(filter.search, m.materialCode, m.materialName),
    );
    return window(rows, filter, (m) => m[filter.sort], (m) => m.materialCode);
  }

  async listMaterialCategories() {
    return [...new Set(this.materials.map((m) => m.category))].sort();
  }

  async listSuppliers(filter: SupplierListFilter) {
    this.supplierFilters.push(filter);
    const rows = this.suppliers.filter(
      (s) =>
        (filter.supplierType === undefined || s.supplierType === filter.supplierType) &&
        (filter.isActive === undefined || s.isActive === filter.isActive) &&
        (filter.missingShortName === undefined || (s.shortName === null) === filter.missingShortName) &&
        contains(filter.search, s.supplierCode, s.supplierName, s.shortName, s.vendorGroup, s.country),
    );
    return window(rows, filter, (s) => s[filter.sort], (s) => s.supplierCode);
  }

  async listFactoryMaterials(filter: FactoryMaterialListFilter) {
    this.pairFilters.push(filter);
    const allowed = filter.onlyUserId === null ? null : this.assigned(filter.onlyUserId);
    const rows = this.pairs.filter(
      (p) =>
        (allowed === null || allowed.includes(p.factoryId)) &&
        (filter.factoryId === undefined || p.factoryId === filter.factoryId) &&
        (filter.category === undefined || p.category === filter.category) &&
        (filter.materialGroup === undefined || p.materialGroup === filter.materialGroup) &&
        (filter.isTracked === undefined || p.isTracked === filter.isTracked) &&
        (filter.isActive === undefined || p.isActive === filter.isActive) &&
        contains(filter.search, p.factoryCode, p.materialCode, p.materialName),
    );
    return window(rows, filter, (p) => p[filter.sort], (p) => `${p.factoryCode}/${p.materialCode}`);
  }
}

/** 6 NL ảo: 4 Premix, 2 Ngoài premix; 3 Category; NL cuối ngưng dùng. */
export function fakeMaterials(): Material[] {
  const rows: [string, string, string, 'Premix' | 'Ngoài premix', boolean][] = [
    ['0101', 'Vitamin thử A', 'Vitamin', 'Premix', true],
    ['0102', 'Vitamin thử E', 'Vitamin', 'Premix', true],
    ['0201', 'Khoáng thử kẽm', 'Khoáng vi lượng', 'Premix', true],
    ['0202', 'Khoáng thử đồng', 'Khoáng vi lượng', 'Premix', true],
    ['0301', 'Enzyme thử phytase', 'Enzyme', 'Ngoài premix', true],
    ['0302', 'Enzyme thử cũ', 'Enzyme', 'Ngoài premix', false],
  ];
  return rows.map(([code, name, category, group, isActive], i) => ({
    materialId: i + 1,
    materialCode: code,
    materialName: name,
    category,
    materialGroup: group,
    packingSpec: i % 2 === 0 ? 'Bao 25kg' : 'Xá (cân xe)',
    bagKg: i % 2 === 0 ? 25 : null,
    itemType: 'RAW',
    pic: null,
    displayDecimals: i % 4,
    isActive,
  }));
}

/** 4 NCC ảo: 2 LOCAL, 2 IMPORT; một NCC chưa có lead time. */
export function fakeSuppliers(): Supplier[] {
  return [
    { supplierId: 1, supplierCode: 'V001', supplierName: 'NCC thử trong nước 1', vendorGroup: 'LOC_RM', country: 'Việt Nam', supplierType: 'LOCAL', leadTimeDays: 7, isActive: true, shortName: 'TN1' },
    { supplierId: 2, supplierCode: 'V002', supplierName: 'NCC thử trong nước 2', vendorGroup: 'LOC_RM', country: 'Việt Nam', supplierType: 'LOCAL', leadTimeDays: null, isActive: true, shortName: null },
    { supplierId: 3, supplierCode: 'V003', supplierName: 'NCC thử nhập khẩu 1', vendorGroup: 'FOR_NRM', country: 'Đức', supplierType: 'IMPORT', leadTimeDays: 45, isActive: true, shortName: 'NK1' },
    { supplierId: 4, supplierCode: 'V004', supplierName: 'NCC thử nhập khẩu 2', vendorGroup: 'FOR_NRM', country: 'Trung Quốc', supplierType: 'IMPORT', leadTimeDays: 30, isActive: false, shortName: null },
  ];
}

/** Mỗi nhà máy 1 → `factoryCount` có cặp với 3 NL đầu; cặp (NM 1, NL 3) đã tắt theo dõi. */
export function fakePairs(factoryCount: number, materials = fakeMaterials()): FactoryMaterial[] {
  const pairs: FactoryMaterial[] = [];
  for (let f = 1; f <= factoryCount; f++) {
    for (const m of materials.slice(0, 3)) {
      pairs.push({
        factoryId: f,
        factoryCode: `NM${String(f).padStart(2, '0')}`,
        factoryName: `Nhà máy thử ${f}`,
        materialId: m.materialId,
        materialCode: m.materialCode,
        materialName: m.materialName,
        category: m.category,
        materialGroup: m.materialGroup,
        isTracked: !(f === 1 && m.materialId === 3),
        isActive: true,
      });
    }
  }
  return pairs;
}
