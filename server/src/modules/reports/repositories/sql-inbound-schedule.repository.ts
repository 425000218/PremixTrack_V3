// Lớp 3: R1 Lịch nhập gọi usp_Report_InboundSchedule (GV-03), tham số khai kiểu. Chỉ đổi cột SQL sang tên trường của domain và ngày DATE
// sang 'YYYY-MM-DD'; không tính gì, không kiểm phạm vi (service làm).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { FactoryRef, InboundPlanRow, InboundReceiptRow, InboundRequestRow, InboundTransferRow } from '../domain/inboundSchedule.js';
import type { InboundScheduleData, InboundScheduleFilter, InboundScheduleRepository } from '../ports.js';

type Raw = Record<string, unknown>;
const num = (v: unknown) => Number(v);
const str = (v: unknown) => String(v);

/** DATE của driver mssql (Date ở UTC nửa đêm hoặc chuỗi) → 'YYYY-MM-DD'. */
export function dateOnly(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return typeof value === 'string' ? value.slice(0, 10) : (value as Date).toISOString().slice(0, 10);
}
/**
 * Ngày chốt mới nhất C của bộ 5 file (`usp_DataFreshness_Get`, cột `LatestSnapshotDate`): cùng nguồn với ngày "Dữ liệu đến" ở thanh trên cùng.
 * Dùng chung R1, R2 (và các báo cáo sau) để mọi tab có cùng một C; null = chưa nạp gì.
 */
export async function readLatestSnapshotDate(procedures: ProcedureService): Promise<string | null> {
  const rows = await procedures.query<Record<string, unknown>>('usp_DataFreshness_Get');
  return dateOnly(rows[0]?.LatestSnapshotDate);
}
const dateRequired = (v: unknown) => dateOnly(v) ?? '';

const factory = (r: Raw, prefix = ''): FactoryRef => ({
  factoryId: num(r[`${prefix}FactoryID`]),
  factoryCode: str(r[`${prefix}FactoryCode`]),
  factoryName: r[`${prefix}FactoryName`] === null ? null : str(r[`${prefix}FactoryName`]),
});

export function toPlanRow(r: Raw): InboundPlanRow {
  return { ...factory(r), supplierId: num(r.SupplierID), supplierCode: str(r.SupplierCode), supplierName: str(r.SupplierName), planDate: dateRequired(r.PlanDate), plannedQtyKg: num(r.PlannedQtyKg) };
}

export function toReceiptRow(r: Raw): InboundReceiptRow {
  return { ...factory(r), supplierId: num(r.SupplierID), supplierCode: str(r.SupplierCode), supplierName: str(r.SupplierName), inventoryDate: dateRequired(r.InventoryDate), receivedQtyKg: num(r.ReceivedQtyKg) };
}

export function toTransferRow(r: Raw): InboundTransferRow {
  return {
    transferNumber: str(r.TransferNumber),
    materialId: num(r.MaterialID),
    from: factory(r, 'From'),
    to: factory(r, 'To'),
    transferStatus: r.TransferStatus as InboundTransferRow['transferStatus'],
    shippedDate: dateOnly(r.ShippedDate),
    receivedDate: dateOnly(r.ReceivedDate),
    transferQtyKg: num(r.TransferQtyKg),
    shippedQtyKg: num(r.ShippedQtyKg),
    receivedQtyKg: num(r.ReceivedQtyKg),
    plannedShipDate: dateOnly(r.PlannedShipDate),
  };
}

export function toRequestRow(r: Raw): InboundRequestRow {
  return { requestCode: str(r.RequestCode), materialId: num(r.MaterialID), from: factory(r, 'From'), to: factory(r, 'To'), requestedQtyKg: num(r.RequestedQtyKg), needByDate: dateRequired(r.NeedByDate) };
}

@Injectable()
export class SqlInboundScheduleRepository implements InboundScheduleRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(filter: InboundScheduleFilter): Promise<InboundScheduleData> {
    const params: ProcParams = {
      From: { type: sql.Date, value: filter.from },
      To: { type: sql.Date, value: filter.to },
      FactoryID: { type: sql.Int, value: filter.factoryId },
      MaterialID: { type: sql.Int, value: filter.materialId },
      SupplierID: { type: sql.Int, value: filter.supplierId },
      SourceType: { type: sql.NVarChar(10), value: filter.sourceType },
      Search: { type: sql.NVarChar(100), value: filter.search },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    };
    const sets = (await this.procedures.queryMulti('usp_Report_InboundSchedule', params)) as unknown as Raw[][];
    const [head = [], plans = [], receipts = [], transfers = [], requests = [], po = []] = sets;
    return {
      snapshotDate: dateOnly(head[0]?.SnapshotDate),
      plans: plans.map(toPlanRow),
      receipts: receipts.map(toReceiptRow),
      transfers: transfers.map(toTransferRow),
      requests: requests.map(toRequestRow),
      // Cộng các nhà máy trong phạm vi thành một ô "PO còn lại" (AC-RPT-01.1); SP đã cộng thô theo nhà máy.
      poRemainingKg: po.reduce((sum, r) => sum + num(r.RemainingQtyKg), 0),
    };
  }

  latestSnapshotDate(): Promise<string | null> {
    return readLatestSnapshotDate(this.procedures);
  }

  async transferLeadDays(): Promise<number> {
    const rows = await this.procedures.query<Raw>('usp_Config_Get');
    return num(rows[0]?.TransferLeadDays ?? 0);
  }
}
