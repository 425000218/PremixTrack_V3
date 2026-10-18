// Interface lớp Repository của module F03 Nạp dữ liệu (Controller → Service ← Repository, đặc tả E.0).
// Bước 4: nạp Master Data (plan TASK-B04). Bước 5 thêm bộ 5 file ngày chốt, Forecast, lịch sử nạp.
import type { MasterData } from './domain/masterData.js';
import type { RowIssue } from './domain/rowIssue.js';

/** Loại lần nạp (CHECK CK_Batch_Type của sys_Import_Batch). */
export const BATCH_TYPES = ['MASTER', 'ONHAND', 'MOVEMENT', 'PO_PENDING', 'POR', 'TRANSFER', 'FORECAST'] as const;
export type BatchType = (typeof BATCH_TYPES)[number];

/** File Master đã đọc: dữ liệu 4 sheet, lỗi cấp sheet / ô (parser), số dòng, SHA-256 của file gốc. */
export interface MasterDataFile {
  data: MasterData;
  issues: RowIssue[];
  totalRows: number;
  checksum: string;
}

export interface MasterDataFileReader {
  /** Không ném lỗi với file hỏng: trả issues (vd "Không đọc được file Excel"). */
  read(content: Uint8Array): MasterDataFile;
}

export const MASTER_DATA_FILE_READER = Symbol('MasterDataFileReader');

/** Lần nạp trước có cùng nội dung file (báo ở bản xem trước, F10). */
export interface PreviousImport {
  batchId: number;
  /** ISO 8601 UTC. */
  importedAt: string;
}

export interface ImportBatchLookup {
  /** usp_Import_FindByChecksum. */
  findByChecksum(batchType: BatchType, checksum: string): Promise<PreviousImport | null>;
}

export const IMPORT_BATCH_LOOKUP = Symbol('ImportBatchLookup');

/** Một dòng sheet Vendors sau khi Service suy SupplierType từ Group (domain supplierTypeFromGroup). */
export interface MasterVendorRow {
  supplierCode: string;
  supplierName: string;
  vendorGroup: string;
  country: string | null;
  supplierType: 'LOCAL' | 'IMPORT';
}

/** Dữ liệu ghi xuống usp_Import_MasterData: đã kiểm, đã làm tròn Bao (kg), không còn số dòng Excel. */
export interface MasterDataWrite {
  plants: { factoryCode: string; warehouseCode: string; factoryName: string | null; region: string; plantType: string | null }[];
  items: {
    materialCode: string;
    materialName: string;
    category: string;
    materialGroup: string;
    packingSpec: string | null;
    bagKg: number | null;
    itemType: string | null;
  }[];
  plantItems: { warehouseCode: string; materialCode: string }[];
  vendors: MasterVendorRow[];
}

export interface MasterImportBatchInfo {
  importDate: string;
  fileName: string;
  fileChecksum: string;
  totalRows: number;
  actorUserId: number;
  actorUsername: string;
  ipAddress: string | null;
}

export const MASTER_ENTITIES = ['factories', 'materials', 'suppliers', 'factoryMaterials'] as const;
export type MasterEntity = (typeof MASTER_ENTITIES)[number];

/** Số đếm thô SP trả cho một bảng (G3: "không đổi" do Service tính). */
export interface MasterEntityCounts {
  inFile: number;
  inserted: number;
  /** Gồm cả dòng chỉ được bật lại (IsActive 0 → 1). */
  updated: number;
  reactivated: number;
  deactivated: number;
}

export interface MasterDataImportRepository {
  /** usp_Import_MasterData: một transaction gồm lần nạp, 4 bảng, BR-31a, nhật ký. */
  importMasterData(
    data: MasterDataWrite,
    batch: MasterImportBatchInfo,
  ): Promise<{ batchId: number; counts: Record<MasterEntity, MasterEntityCounts> }>;
}

export const MASTER_DATA_IMPORT_REPOSITORY = Symbol('MasterDataImportRepository');

export interface RawFileStorage {
  /** Lưu file gốc theo SHA-256 (F9); đã có file cùng tên thì bỏ qua. */
  save(batchType: BatchType, checksum: string, content: Uint8Array): Promise<void>;
}

export const RAW_FILE_STORAGE = Symbol('RawFileStorage');
