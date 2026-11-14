// Use case: ghi file Master Data (POST /imports/master-data, đặc tả 5.3 "Nạp Master", BR-31, BR-31a).
// Thứ tự: phạm vi ALL (403) → đọc + kiểm lại file (có lỗi → 400 + nhật ký FAILURE, không ghi gì) → lưu file gốc →
// usp_Import_MasterData (một transaction: lần nạp, 4 bảng, BR-31a, nhật ký SUCCESS). Ngày nạp = hôm nay theo APP_TIMEZONE.
import { Inject, Injectable } from '@nestjs/common';
import { AUDIT_WRITER, type AuditWriter } from '../../../common/audit/audit-writer.js';
import { AppClock } from '../../../common/time/app-clock.js';
import type { SessionUser } from '../../auth/ports.js';
import { supplierTypeFromGroup, type MasterData } from '../domain/masterData.js';
import { roundKg } from '../domain/quantity.js';
import {
  MASTER_DATA_FILE_READER,
  MASTER_DATA_IMPORT_REPOSITORY,
  MASTER_ENTITIES,
  RAW_FILE_STORAGE,
  type MasterDataFileReader,
  type MasterDataImportRepository,
  type MasterDataWrite,
  type MasterEntity,
  type MasterEntityCounts,
  type RawFileStorage,
} from '../ports.js';
import { finalizeRawFiles } from './import-file.services.js';
import { analyzeMasterData, assertNoErrors, requireAllFactoriesScope } from './master-data-analysis.js';

export interface ImportMasterDataInput {
  user: SessionUser;
  ipAddress: string | null;
  fileName: string;
  content: Uint8Array;
}

export interface MasterEntityResult extends MasterEntityCounts {
  unchanged: number;
}

export interface ImportMasterDataResult {
  batchId: number;
  importDate: string;
  totalRows: number;
  counts: Record<MasterEntity, MasterEntityResult>;
}

/** Bỏ số dòng Excel; làm tròn Bao (kg) về kg nguyên (BR-01a, F5); suy LOCAL / IMPORT từ Group (AC-T2.01). */
export function toMasterDataWrite(data: MasterData): MasterDataWrite {
  return {
    plants: data.plants.map(({ factoryCode, warehouseCode, factoryName, region, plantType }) => ({
      factoryCode,
      warehouseCode,
      factoryName,
      region,
      plantType,
    })),
    items: data.items.map((i) => ({
      materialCode: i.materialCode,
      materialName: i.materialName,
      category: i.category,
      materialGroup: i.materialGroup,
      packingSpec: i.packingSpec,
      bagKg: i.bagKg === null ? null : roundKg(i.bagKg),
      itemType: i.itemType,
    })),
    plantItems: data.plantItems.map(({ warehouseCode, materialCode }) => ({ warehouseCode, materialCode })),
    vendors: data.vendors.map((v) => {
      const supplierType = supplierTypeFromGroup(v.vendorGroup);
      // validateMasterData đã báo lỗi Group sai tiền tố nên tới đây luôn có giá trị; còn null là lỗi lập trình.
      if (supplierType === null) throw new Error(`Group chưa được kiểm: ${v.vendorGroup}`);
      return { supplierCode: v.supplierCode, supplierName: v.supplierName, vendorGroup: v.vendorGroup, country: v.country, supplierType };
    }),
  };
}

@Injectable()
export class ImportMasterDataService {
  constructor(
    @Inject(MASTER_DATA_FILE_READER) private readonly reader: MasterDataFileReader,
    @Inject(MASTER_DATA_IMPORT_REPOSITORY) private readonly repository: MasterDataImportRepository,
    @Inject(RAW_FILE_STORAGE) private readonly storage: RawFileStorage,
    @Inject(AUDIT_WRITER) private readonly audit: AuditWriter,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: ImportMasterDataInput): Promise<ImportMasterDataResult> {
    requireAllFactoriesScope(input.user);
    const analysis = analyzeMasterData(this.reader, input.fileName, input.content);
    if (analysis.errors.length > 0) {
      await this.audit.write({
        userId: input.user.userId,
        username: input.user.username,
        action: 'import.master',
        entityType: 'sys_Import_Batch',
        result: 'FAILURE',
        detail: `File ${input.fileName.slice(0, 200)}: ${analysis.errors.length} lỗi, không ghi gì`,
        ipAddress: input.ipAddress,
      });
      assertNoErrors(analysis); // ném 400 kèm từng lỗi
    }

    const importDate = this.clock.today();
    // File gốc lưu tạm theo SHA-256 trước khi gọi SP (lỗi → dừng, chưa đụng CSDL); có BatchID thì đổi tên (US-SUP-12).
    await this.storage.saveTemp('MASTER', analysis.file.checksum, input.content);
    const { batchId, counts } = await this.repository.importMasterData(toMasterDataWrite(analysis.file.data), {
      importDate,
      fileName: input.fileName,
      fileChecksum: analysis.file.checksum,
      totalRows: analysis.file.totalRows,
      actorUserId: input.user.userId,
      actorUsername: input.user.username,
      ipAddress: input.ipAddress,
    });

    await finalizeRawFiles(this.storage, [{ batchType: 'MASTER', checksum: analysis.file.checksum, batchId, fileName: input.fileName, content: input.content }]);

    // "Không đổi" = có trong file mà không thêm, không sửa (SP chỉ trả số đếm thô, G3).
    const result = {} as Record<MasterEntity, MasterEntityResult>;
    for (const entity of MASTER_ENTITIES) {
      const c = counts[entity];
      result[entity] = { ...c, unchanged: c.inFile - c.inserted - c.updated };
    }
    return { batchId, importDate, totalRows: analysis.file.totalRows, counts: result };
  }
}
