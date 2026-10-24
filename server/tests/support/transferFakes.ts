// Repository giả cho test service và e2e của module TO (plan TASK-TO). Lọc, tìm, sắp xếp, cắt trang trong bộ nhớ theo đúng
// ý nghĩa tham số của usp_Transfer_List (kể cả điều kiện "đang đi đường" của BR-20 và phạm vi nhà máy qua @OnlyUserID).
// Dữ liệu ảo (BR-30). Mã nhà máy giả: 1 DN, 2 BD, 3 VL2, 4 HG, 5 BD1, 6 BD2.
import type { TransferContext, TransferLine, TransferListFilter, TransferRepository } from '../../src/modules/transfer/ports.js';

export const FAKE_SNAPSHOT = '2026-10-05';
export const FAKE_CONTEXT: TransferContext = { snapshotDate: FAKE_SNAPSHOT, transitAlertDays: 7 };

const base = {
  category: 'Vitamin',
  materialGroup: 'Premix',
  batchId: 7,
  batchSnapshotDate: FAKE_SNAPSHOT,
  batchImportedAt: '2026-10-05T03:00:00.000Z',
  transferQtyKg: 1000,
  receivedQtyKg: 0,
  postedQtyKg: 0,
};

/** Năm dòng TO ảo: TO-001 (2 dòng, BD → HG, đi đường, một dòng đi lâu), TO-002 (đã nhận), TO-003 (chưa xuất), TO-004 (nhận sau C). */
export function fakeTransfers(): TransferLine[] {
  return [
    {
      ...base,
      transferId: 1,
      transferNumber: 'TO-001',
      materialId: 101,
      materialCode: 'ZZ01',
      materialName: 'Vitamin thử A',
      fromFactoryId: 2,
      fromFactoryCode: 'BD',
      toFactoryId: 4,
      toFactoryCode: 'HG',
      transferStatus: 'Shipped',
      shippedDate: '2026-09-28',
      receivedDate: null,
      shippedQtyKg: 500,
    },
    {
      ...base,
      transferId: 2,
      transferNumber: 'TO-001',
      materialId: 102,
      materialCode: 'ZZ02',
      materialName: 'Khoáng thử B',
      category: 'Khoáng',
      fromFactoryId: 2,
      fromFactoryCode: 'BD',
      toFactoryId: 4,
      toFactoryCode: 'HG',
      transferStatus: 'Shipped',
      shippedDate: '2026-10-03',
      receivedDate: null,
      shippedQtyKg: 300,
    },
    {
      ...base,
      transferId: 3,
      transferNumber: 'TO-002',
      materialId: 101,
      materialCode: 'ZZ01',
      materialName: 'Vitamin thử A',
      fromFactoryId: 1,
      fromFactoryCode: 'DN',
      toFactoryId: 3,
      toFactoryCode: 'VL2',
      transferStatus: 'Received',
      shippedDate: '2026-10-01',
      receivedDate: '2026-10-02',
      shippedQtyKg: 200,
      receivedQtyKg: 200,
      postedQtyKg: 200,
    },
    {
      ...base,
      transferId: 4,
      transferNumber: 'TO-003',
      materialId: 103,
      materialCode: 'ZZ03',
      materialName: 'Enzyme thử C',
      category: 'Enzyme',
      materialGroup: 'Ngoài premix',
      fromFactoryId: 4,
      fromFactoryCode: 'HG',
      toFactoryId: 1,
      toFactoryCode: 'DN',
      transferStatus: 'Created',
      shippedDate: null,
      receivedDate: null,
      shippedQtyKg: 0,
    },
    {
      ...base,
      transferId: 5,
      transferNumber: 'TO-004',
      materialId: 102,
      materialCode: 'ZZ02',
      materialName: 'Khoáng thử B',
      category: 'Khoáng',
      fromFactoryId: 3,
      fromFactoryCode: 'VL2',
      toFactoryId: 2,
      toFactoryCode: 'BD',
      transferStatus: 'Received',
      shippedDate: '2026-10-03',
      receivedDate: '2026-10-06',
      shippedQtyKg: 400,
      receivedQtyKg: 400,
      postedQtyKg: 0,
    },
  ];
}

const SORT_KEY: Record<string, (r: TransferLine) => string | number | null> = {
  transferNumber: (r) => r.transferNumber,
  materialCode: (r) => r.materialCode,
  materialName: (r) => r.materialName,
  fromFactoryCode: (r) => r.fromFactoryCode,
  toFactoryCode: (r) => r.toFactoryCode,
  transferStatus: (r) => r.transferStatus,
  shippedDate: (r) => r.shippedDate,
  receivedDate: (r) => r.receivedDate,
  shippedQtyKg: (r) => r.shippedQtyKg,
  postedQtyKg: (r) => r.postedQtyKg,
};

/** Điều kiện "đang đi đường" của usp_Transfer_List (BR-20 tại ngày chốt). */
export function inTransitAt(r: TransferLine, snapshot: string): boolean {
  return r.transferStatus !== 'Created' && r.shippedDate !== null && r.shippedDate <= snapshot && (r.receivedDate === null || r.receivedDate > snapshot);
}

export class FakeTransferRepository implements TransferRepository {
  readonly filters: TransferListFilter[] = [];
  constructor(
    private readonly rows: TransferLine[] = fakeTransfers(),
    private readonly assignedFactories: (userId: number) => number[] = () => [],
  ) {}

  async list(filter: TransferListFilter) {
    this.filters.push(filter);
    const scope = filter.onlyUserId === null ? null : this.assignedFactories(filter.onlyUserId);
    const matched = this.rows.filter((r) => {
      if (filter.status && r.transferStatus !== filter.status) return false;
      if (filter.fromFactoryId !== undefined && r.fromFactoryId !== filter.fromFactoryId) return false;
      if (filter.toFactoryId !== undefined && r.toFactoryId !== filter.toFactoryId) return false;
      if (filter.materialId !== undefined && r.materialId !== filter.materialId) return false;
      if (filter.category && r.category !== filter.category) return false;
      if (filter.materialGroup && r.materialGroup !== filter.materialGroup) return false;
      if (filter.shippedFrom && (r.shippedDate === null || r.shippedDate < filter.shippedFrom)) return false;
      if (filter.shippedTo && (r.shippedDate === null || r.shippedDate > filter.shippedTo)) return false;
      if (filter.inTransitOnly && !inTransitAt(r, FAKE_SNAPSHOT)) return false;
      if (scope && !scope.includes(r.fromFactoryId) && !scope.includes(r.toFactoryId)) return false;
      if (filter.search) {
        const t = filter.search.toLowerCase();
        if (![r.transferNumber, r.materialCode, r.materialName].some((v) => v.toLowerCase().includes(t))) return false;
      }
      return true;
    });
    const key = SORT_KEY[filter.sort];
    const sorted = [...matched].sort((a, b) => {
      const ka = key(a);
      const kb = key(b);
      // NULL xếp cuối (cả khi giảm dần), như CASE trong SP.
      if (ka === null || kb === null) return ka === null && kb === null ? 0 : ka === null ? 1 : -1;
      const c = ka < kb ? -1 : ka > kb ? 1 : 0;
      return (filter.order === 'desc' ? -c : c) || a.transferNumber.localeCompare(b.transferNumber) || a.materialCode.localeCompare(b.materialCode);
    });
    const items = filter.limit === null ? sorted.slice(filter.offset) : sorted.slice(filter.offset, filter.offset + filter.limit);
    return { items, totalItems: matched.length, context: FAKE_CONTEXT };
  }

  async findLines(transferNumber: string) {
    return {
      lines: this.rows.filter((r) => r.transferNumber === transferNumber),
      context: FAKE_CONTEXT,
    };
  }
}
