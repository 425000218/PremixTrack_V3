// Service danh mục chỉ xem F02a (plan TASK-B03) với repository giả: mặc định sắp xếp, truyền bộ lọc, phạm vi nhà máy
// (E2: NL, NCC không lọc phạm vi; E6: cặp lọc theo NM gán, factoryId ngoài phạm vi → 403 trước khi gọi repository).
import { beforeEach, describe, expect, it } from 'vitest';
import { ForbiddenError } from '../../src/common/errors.js';
import { toPageRequest } from '../../src/common/pagination/pagination.js';
import { toAuthUser } from '../../src/modules/auth/ports.js';
import { ListFactoryMaterialsService } from '../../src/modules/master-data/services/list-factory-materials.service.js';
import { ListMaterialCategoriesService } from '../../src/modules/master-data/services/list-material-categories.service.js';
import { ListMaterialsService } from '../../src/modules/master-data/services/list-materials.service.js';
import { ListSuppliersService } from '../../src/modules/master-data/services/list-suppliers.service.js';
import { fakeUser } from '../support/authFakes.js';
import { FakeCatalogRepository, fakeMaterials, fakePairs, fakeSuppliers } from '../support/catalogFakes.js';

const admin = toAuthUser(fakeUser(1, 'thu.admin', 'ADMIN', 'x').user);
const factoryUser = toAuthUser(fakeUser(4, 'thu.factory', 'FACTORY', 'x', [2, 5]).user);
const viewer = toAuthUser(fakeUser(5, 'thu.viewer', 'VIEWER', 'x').user);

let repo: FakeCatalogRepository;
beforeEach(() => {
  repo = new FakeCatalogRepository(fakeMaterials(), fakeSuppliers(), fakePairs(5), (id) => (id === 4 ? [2, 5] : []));
});

describe('ListMaterialsService', () => {
  it('mặc định sắp xếp theo mã NL, trang 20; meta đúng tổng', async () => {
    const r = await new ListMaterialsService(repo).execute({ page: toPageRequest({}) });
    expect(repo.materialFilters[0]).toMatchObject({ sort: 'materialCode', order: 'asc', offset: 0, limit: 20 });
    expect(r.items.map((m) => m.materialCode)).toEqual(['0101', '0102', '0201', '0202', '0301', '0302']);
    expect(r.meta).toEqual({ page: 1, pageSize: 20, totalItems: 6, totalPages: 1 });
  });

  it('lọc Category + Nhóm + trạng thái, tìm theo tên; trang 2 cỡ 10 → offset 10', async () => {
    const svc = new ListMaterialsService(repo);
    const r = await svc.execute({ page: toPageRequest({ search: 'thử' }), category: 'Enzyme', materialGroup: 'Ngoài premix', isActive: true });
    expect(r.items.map((m) => m.materialCode)).toEqual(['0301']);
    await svc.execute({ page: toPageRequest({ page: 2, pageSize: '10', sort: 'category', order: 'desc' }) });
    expect(repo.materialFilters[1]).toMatchObject({ sort: 'category', order: 'desc', offset: 10, limit: 10 });
  });

  it('E2: người phạm vi ASSIGNED vẫn gọi được và không có tham số phạm vi (danh mục chung)', async () => {
    const r = await new ListMaterialsService(repo).execute({ page: toPageRequest({ pageSize: 'all' }) });
    expect(r.meta).toEqual({ page: 1, pageSize: 'all', totalItems: 6, totalPages: 1 });
    expect(Object.keys(repo.materialFilters[0])).not.toContain('onlyUserId');
  });

  it('categories: giá trị khác nhau, đã sắp xếp', async () => {
    expect(await new ListMaterialCategoriesService(repo).execute()).toEqual(['Enzyme', 'Khoáng vi lượng', 'Vitamin']);
  });
});

describe('ListSuppliersService', () => {
  it('mặc định theo mã NCC; lọc loại IMPORT và trạng thái; lead time null giữ nguyên (G3)', async () => {
    const svc = new ListSuppliersService(repo);
    const all = await svc.execute({ page: toPageRequest({}) });
    expect(repo.supplierFilters[0].sort).toBe('supplierCode');
    expect(all.items.find((s) => s.supplierCode === 'V002')!.leadTimeDays).toBeNull();
    const imp = await svc.execute({ page: toPageRequest({}), supplierType: 'IMPORT', isActive: true });
    expect(imp.items.map((s) => s.supplierCode)).toEqual(['V003']);
  });

  it('tìm theo quốc gia và Vendor Group', async () => {
    const svc = new ListSuppliersService(repo);
    expect((await svc.execute({ page: toPageRequest({ search: 'đức' }) })).items.map((s) => s.supplierCode)).toEqual(['V003']);
    expect((await svc.execute({ page: toPageRequest({ search: 'LOC_' }) })).meta.totalItems).toBe(2);
  });
});

describe('ListFactoryMaterialsService (phạm vi nhà máy)', () => {
  it('phạm vi ALL: onlyUserId null, thấy cặp mọi nhà máy', async () => {
    const r = await new ListFactoryMaterialsService(repo).execute({ user: viewer, page: toPageRequest({ pageSize: 'all' }) });
    expect(repo.pairFilters[0]).toMatchObject({ onlyUserId: null, sort: 'factoryCode' });
    expect(r.meta.totalItems).toBe(15);
  });

  it('AC-02a.P1: FACTORY gán NM 2, 5 không truyền factoryId → chỉ cặp của NM 2, 5', async () => {
    const r = await new ListFactoryMaterialsService(repo).execute({ user: factoryUser, page: toPageRequest({ pageSize: 'all' }) });
    expect(repo.pairFilters[0].onlyUserId).toBe(4);
    expect([...new Set(r.items.map((p) => p.factoryId))]).toEqual([2, 5]);
  });

  it('AC-02a.P2: factoryId ngoài phạm vi → 403, không gọi repository', async () => {
    await expect(new ListFactoryMaterialsService(repo).execute({ user: factoryUser, page: toPageRequest({}), factoryId: 3 })).rejects.toBeInstanceOf(ForbiddenError);
    expect(repo.pairFilters).toHaveLength(0);
  });

  it('factoryId trong phạm vi + lọc isTracked=false → chỉ cặp đã tắt của nhà máy đó', async () => {
    const svc = new ListFactoryMaterialsService(repo);
    expect((await svc.execute({ user: factoryUser, page: toPageRequest({}), factoryId: 5 })).meta.totalItems).toBe(3);
    const off = await svc.execute({ user: admin, page: toPageRequest({}), factoryId: 1, isTracked: false });
    expect(off.items.map((p) => `${p.factoryCode}/${p.materialCode}`)).toEqual(['NM01/0201']);
  });
});
