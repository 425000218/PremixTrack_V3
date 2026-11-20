// Lớp 3: R2 đọc phiếu nhận qua usp_Report_SupplierReceipts và ngày chốt C qua `readLatestSnapshotDate` (usp_DataFreshness_Get, dùng chung với R1) (GV-03),
// tham số khai kiểu. Không gom kỳ, không kiểm phạm vi (Service làm); chỉ đổi cột SQL sang trường của domain.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { SupplierReceipt } from '../domain/supplierReceipts.js';
import { dateOnly, readLatestSnapshotDate } from './sql-inbound-schedule.repository.js';
import type { SupplierReceiptsFilter, SupplierReceiptsRepository } from '../supplier-receipts.ports.js';

export interface SupplierReceiptRecord {
  ReceiptNumber: string;
  InventoryDate: Date | string;
  FactoryID: number;
  FactoryCode: string;
  FactoryName: string | null;
  SupplierID: number;
  SupplierCode: string;
  SupplierName: string;
  MaterialID: number;
  MaterialCode: string;
  MaterialName: string;
  ReceivedQtyKg: number | string;
}

/** Ngày SQL (DATE) → 'YYYY-MM-DD'. */
function dateOnly(value: Date | string): string {
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

export function toSupplierReceipt(row: SupplierReceiptRecord): SupplierReceipt {
  return {
    receiptNumber: row.ReceiptNumber,
    inventoryDate: dateOnly(row.InventoryDate) ?? '',
    factoryId: Number(row.FactoryID),
    factoryCode: row.FactoryCode,
    factoryName: row.FactoryName,
    supplierId: Number(row.SupplierID),
    supplierCode: row.SupplierCode,
    supplierName: row.SupplierName,
    materialId: Number(row.MaterialID),
    materialCode: row.MaterialCode,
    materialName: row.MaterialName,
    receivedQtyKg: Number(row.ReceivedQtyKg),
  };
}

@Injectable()
export class SqlSupplierReceiptsRepository implements SupplierReceiptsRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(filter: SupplierReceiptsFilter): Promise<SupplierReceipt[]> {
    const rows = await this.procedures.query<SupplierReceiptRecord>('usp_Report_SupplierReceipts', {
      From: { type: sql.Date, value: filter.from },
      To: { type: sql.Date, value: filter.to },
      FactoryID: { type: sql.Int, value: filter.factoryId },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      SupplierID: { type: sql.Int, value: filter.supplierId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    });
    return rows.map(toSupplierReceipt);
  }

  latestSnapshotDate(): Promise<string | null> {
    return readLatestSnapshotDate(this.procedures);
  }
}
