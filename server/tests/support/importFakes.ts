// Repository, kho file giả cho test service và e2e của F03a nạp Master Data (không cần CSDL). Dữ liệu ảo (BR-30).
// FakeMasterDataImportRepository chỉ GHI LẠI lời gọi và trả số đếm "lần đầu nạp" (mọi dòng là thêm mới); hành vi
// upsert, BR-31a thật của SP kiểm ở tests/db/import.db.test.ts.
import type {
  BatchType,
  ImportBatchLookup,
  MasterDataImportRepository,
  MasterDataWrite,
  MasterEntity,
  MasterEntityCounts,
  MasterImportBatchInfo,
  PreviousImport,
  RawFileStorage,
} from '../../src/modules/import/ports.js';

export class FakeMasterDataImportRepository implements MasterDataImportRepository {
  readonly calls: { data: MasterDataWrite; batch: MasterImportBatchInfo }[] = [];
  /** Đặt lỗi để giả lập SP THROW (vd { number: 50409 }). */
  failWith: Error | null = null;
  private nextBatchId = 100;

  async importMasterData(data: MasterDataWrite, batch: MasterImportBatchInfo) {
    if (this.failWith) throw this.failWith;
    this.calls.push({ data: structuredClone(data), batch: { ...batch } });
    const firstLoad = (n: number): MasterEntityCounts => ({ inFile: n, inserted: n, updated: 0, reactivated: 0, deactivated: 0 });
    const counts: Record<MasterEntity, MasterEntityCounts> = {
      factories: firstLoad(data.plants.length),
      materials: firstLoad(data.items.length),
      suppliers: firstLoad(data.vendors.length),
      factoryMaterials: firstLoad(data.plantItems.length),
    };
    return { batchId: this.nextBatchId++, counts };
  }
}

export class FakeImportBatchLookup implements ImportBatchLookup {
  readonly known = new Map<string, PreviousImport>();

  async findByChecksum(batchType: BatchType, checksum: string): Promise<PreviousImport | null> {
    return this.known.get(`${batchType}|${checksum}`) ?? null;
  }
}

export class MemoryRawFileStorage implements RawFileStorage {
  readonly saved = new Map<string, Uint8Array>();
  failWith: Error | null = null;

  async save(batchType: BatchType, checksum: string, content: Uint8Array): Promise<void> {
    if (this.failWith) throw this.failWith;
    this.saved.set(`${batchType}/${checksum}`, content);
  }
}
