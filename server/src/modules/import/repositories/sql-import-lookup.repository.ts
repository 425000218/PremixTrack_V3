// Lớp 3: tra cứu chỉ đọc cho bước phân tích (ngoài transaction) — usp_Import_GetReference, usp_Import_LookupReceipts,
// usp_Import_GetLatest (GV-03). Không quy tắc nghiệp vụ: chỉ đổi dòng SQL sang bảng tra.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import { receiptKey } from '../domain/poReceipt.js';
import { pairKey } from '../domain/referenceData.js';
import type { BatchType, ImportLookupRepository, ImportReference } from '../ports.js';
import { dateOnly, tvp } from './tvp.js';

@Injectable()
export class SqlImportLookupRepository implements ImportLookupRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async loadReference(): Promise<ImportReference> {
    const [factories = [], materials = [], pairs = [], suppliers = []] = await this.procedures.queryMulti('usp_Import_GetReference');
    const bagKgByMaterial = new Map<number, number>();
    for (const m of materials) if (m.BagKg !== null && m.BagKg !== undefined) bagKgByMaterial.set(Number(m.MaterialID), Number(m.BagKg));
    return {
      data: {
        factoryIdByWarehouse: new Map(factories.map((f) => [String(f.WarehouseCode).toUpperCase(), Number(f.FactoryID)])),
        factoryIdByCode: new Map(factories.map((f) => [String(f.FactoryCode).toUpperCase(), Number(f.FactoryID)])),
        materialIdByCode: new Map(materials.map((m) => [String(m.MaterialCode).toUpperCase(), Number(m.MaterialID)])),
        plantItemPairs: new Set(pairs.map((p) => pairKey(Number(p.FactoryID), Number(p.MaterialID)))),
      },
      supplierCodes: new Set(suppliers.map((s) => String(s.SupplierCode).toUpperCase())),
      bagKgByMaterial,
    };
  }

  async storedReceiptDates(receiptNumbers: string[]): Promise<Map<string, string>> {
    if (receiptNumbers.length === 0) return new Map();
    const rows = await this.procedures.query<{ ReceiptNumber: string; MaterialID: number; InventoryDate: Date | string }>('usp_Import_LookupReceipts', {
      Numbers: {
        type: sql.TVP,
        value: tvp('dbo.ImportReceiptNumberList', [['ReceiptNumber', sql.NVarChar(30)]], receiptNumbers.map((n) => [n])),
      },
    });
    return new Map(rows.map((r) => [receiptKey(r.ReceiptNumber, Number(r.MaterialID)), dateOnly(r.InventoryDate) ?? '']));
  }

  async latestSnapshotDates(): Promise<Partial<Record<BatchType, string>>> {
    const rows = await this.procedures.query<{ BatchType: BatchType; LatestSnapshotDate: Date | string | null }>('usp_Import_GetLatest');
    const out: Partial<Record<BatchType, string>> = {};
    for (const r of rows) {
      const d = dateOnly(r.LatestSnapshotDate);
      if (d) out[r.BatchType] = d;
    }
    return out;
  }
}
