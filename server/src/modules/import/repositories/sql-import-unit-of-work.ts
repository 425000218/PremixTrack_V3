// Lớp 3: ghi bộ 5 file và Forecast — gọi các SP usp_Import_* trong MỘT transaction (GV-03, đặc tả E.2 F03).
// Không quy tắc nghiệp vụ: dữ liệu đến đây đã được Service kiểm và tra mã. Lỗi ở bất kỳ SP nào → ProcedureService.withTransaction
// hoàn tác cả khối (lần nạp, dữ liệu, cảnh báo, nhật ký). Kiểu TVP phải khớp database/procedures/_types/Import*.sql.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { fit } from '../../../common/audit/sql-audit-writer.js';
import type { AuditEntry } from '../../../common/audit/audit-writer.js';
import { ProcedureService, type ProcedureExecutor } from '../../../database/procedure.service.js';
import type { DateRange } from '../domain/dates.js';
import type { ForecastRecord } from '../domain/forecast.js';
import type { MovementRecord } from '../domain/movement.js';
import type { SohRecord } from '../domain/onHand.js';
import type { NewSupplier, PoPendingRecord } from '../domain/poPending.js';
import type { PoReceiptRecord } from '../domain/poReceipt.js';
import type { PairQty } from '../domain/qualityChecks.js';
import type { TransferRecord } from '../domain/transfer.js';
import type { ImportTransaction, ImportUnitOfWork, NewImportBatch, QualityIssueWrite, ReplaceCounts } from '../ports.js';
import { dateOnly, kg, tvp } from './tvp.js';

interface ReplaceRow {
  ReplacedRows: number;
  InsertedRows: number;
}

const toReplace = (row: ReplaceRow | undefined): ReplaceCounts => ({
  replacedRows: Number(row?.ReplacedRows ?? 0),
  insertedRows: Number(row?.InsertedRows ?? 0),
});

/** Bảng TVP cho từng loại file; export để test kiểm đúng cột, thứ tự, giá trị trước khi gửi xuống SQL Server. */
export const importTvps = {
  soh: (rows: SohRecord[]) =>
    tvp('dbo.ImportSohList', [['FactoryID', sql.Int()], ['MaterialID', sql.Int()], ['SohQtyKg', kg()]], rows.map((r) => [r.factoryId, r.materialId, r.sohKg])),

  movement: (rows: MovementRecord[]) =>
    tvp(
      'dbo.ImportMovementList',
      [
        ['FactoryID', sql.Int()],
        ['MaterialID', sql.Int()],
        ['BeginQtyKg', kg()],
        ['ReceiveQtyKg', kg()],
        ['WipIssueQtyKg', kg()],
        ['TransferInQtyKg', kg()],
        ['TransferOutQtyKg', kg()],
        ['AdjustQtyKg', kg()],
        ['ClosedQtyKg', kg()],
      ],
      rows.map((r) => [r.factoryId, r.materialId, r.qty.begin, r.qty.receive, r.qty.wipIssue, r.qty.transferIn, r.qty.transferOut, r.qty.adjust, r.qty.closed]),
    ),

  poPending: (rows: PoPendingRecord[]) =>
    tvp(
      'dbo.ImportPoPendingList',
      [
        ['FactoryID', sql.Int()],
        ['SupplierCode', sql.NVarChar(20)],
        ['DocType', sql.NVarChar(3)],
        ['PONumber', sql.NVarChar(30)],
        ['MaterialID', sql.Int()],
        ['OrderedQtyKg', kg()],
        ['ReceivedQtyKg', kg()],
        ['RemainingQtyKg', kg()],
        ['DeliveryDate', sql.Date()],
        ['LineStatus', sql.NVarChar(20)],
        ['PONote', sql.NVarChar(1000)],
      ],
      rows.map((r) => [
        r.factoryId,
        r.supplierCode,
        r.docType,
        r.poNumber,
        r.materialId,
        r.orderedQtyKg,
        r.receivedQtyKg,
        r.remainingQtyKg,
        r.deliveryDate,
        r.lineStatus,
        r.poNote,
      ]),
    ),

  newSuppliers: (rows: NewSupplier[]) =>
    tvp(
      'dbo.ImportNewSupplierList',
      [
        ['SupplierCode', sql.NVarChar(20)],
        ['SupplierName', sql.NVarChar(250)],
        ['VendorGroup', sql.NVarChar(20)],
        ['SupplierType', sql.NVarChar(10)],
      ],
      rows.map((s) => [s.supplierCode, s.supplierName, s.vendorGroup, s.supplierType]),
    ),

  poReceipt: (rows: PoReceiptRecord[]) =>
    tvp(
      'dbo.ImportPoReceiptList',
      [
        ['ReceiptNumber', sql.NVarChar(30)],
        ['PONumber', sql.NVarChar(30)],
        ['PAGNumber', sql.NVarChar(30)],
        ['FactoryID', sql.Int()],
        ['SupplierCode', sql.NVarChar(20)],
        ['MaterialID', sql.Int()],
        ['InventoryDate', sql.Date()],
        ['ReceivedQtyKg', kg()],
      ],
      rows.map((r) => [r.receiptNumber, r.poNumber, r.pagNumber, r.factoryId, r.supplierCode, r.materialId, r.inventoryDate, r.receivedQtyKg]),
    ),

  transfer: (rows: TransferRecord[]) =>
    tvp(
      'dbo.ImportTransferList',
      [
        ['TransferNumber', sql.NVarChar(30)],
        ['MaterialID', sql.Int()],
        ['FromFactoryID', sql.Int()],
        ['ToFactoryID', sql.Int()],
        ['TransferStatus', sql.NVarChar(10)],
        ['ShippedDate', sql.Date()],
        ['ReceivedDate', sql.Date()],
        ['TransferQtyKg', kg()],
        ['ShippedQtyKg', kg()],
        ['ReceivedQtyKg', kg()],
        ['PostedQtyKg', kg()],
        ['ScrappedQtyKg', kg()],
      ],
      rows.map((r) => [
        r.transferNumber,
        r.materialId,
        r.fromFactoryId,
        r.toFactoryId,
        r.status,
        r.shippedDate,
        r.receivedDate,
        r.qty.transfer,
        r.qty.shipped,
        r.qty.received,
        r.qty.posted,
        r.qty.scrapped,
      ]),
    ),

  forecast: (rows: ForecastRecord[]) =>
    tvp('dbo.ImportForecastList', [['FactoryID', sql.Int()], ['MaterialID', sql.Int()], ['ForecastQtyKg', kg()]], rows.map((r) => [r.factoryId, r.materialId, r.qtyKg])),

  issues: (rows: QualityIssueWrite[]) =>
    tvp(
      'dbo.ImportQualityIssueList',
      [
        ['RuleCode', sql.NVarChar(30)],
        ['Severity', sql.NVarChar(10)],
        ['FactoryID', sql.Int()],
        ['MaterialID', sql.Int()],
        ['Detail', sql.NVarChar(1000)],
      ],
      rows.map((i) => [i.ruleCode, i.severity, i.factoryId, i.materialId, i.detail]),
    ),
};

export class SqlImportTransaction implements ImportTransaction {
  constructor(private readonly exec: ProcedureExecutor) {}

  async createBatch(b: NewImportBatch): Promise<number> {
    const rows = await this.exec.query<{ BatchID: number }>('usp_Import_CreateBatch', {
      BatchType: { type: sql.NVarChar(12), value: b.batchType },
      SnapshotDate: { type: sql.Date, value: b.snapshotDate },
      CutoffDate: { type: sql.Date, value: b.cutoffDate },
      PeriodMonth: { type: sql.Date, value: b.periodMonth },
      FileName: { type: sql.NVarChar(255), value: b.fileName.slice(0, 255) },
      FileChecksum: { type: sql.NVarChar(64), value: b.fileChecksum },
      TotalRows: { type: sql.Int, value: b.totalRows },
      ValidRows: { type: sql.Int, value: b.validRows },
      ErrorRows: { type: sql.Int, value: 0 },
      ImportedBy: { type: sql.Int, value: b.importedBy },
      Notes: { type: sql.NVarChar(500), value: b.notes },
    });
    if (!rows[0]) throw new Error('usp_Import_CreateBatch không trả BatchID');
    return Number(rows[0].BatchID);
  }

  async writeOnHand(batchId: number, rows: SohRecord[]) {
    const r = await this.exec.query<ReplaceRow>('usp_Import_OnHand', {
      BatchID: { type: sql.Int, value: batchId },
      Rows: { type: sql.TVP, value: importTvps.soh(rows) },
    });
    return toReplace(r[0]);
  }

  async writeMovement(batchId: number, rows: MovementRecord[]) {
    const r = await this.exec.query<ReplaceRow>('usp_Import_Movement', {
      BatchID: { type: sql.Int, value: batchId },
      Rows: { type: sql.TVP, value: importTvps.movement(rows) },
    });
    return toReplace(r[0]);
  }

  async writePoPending(batchId: number, rows: PoPendingRecord[], newSuppliers: NewSupplier[]) {
    const r = await this.exec.query<ReplaceRow & { NewSuppliers: number }>('usp_Import_PoPending', {
      BatchID: { type: sql.Int, value: batchId },
      Rows: { type: sql.TVP, value: importTvps.poPending(rows) },
      NewSuppliers: { type: sql.TVP, value: importTvps.newSuppliers(newSuppliers) },
    });
    return { ...toReplace(r[0]), newSuppliers: Number(r[0]?.NewSuppliers ?? 0) };
  }

  async writePoReceipt(batchId: number, range: DateRange, rows: PoReceiptRecord[]) {
    const r = await this.exec.query<ReplaceRow>('usp_Import_PoReceipt', {
      BatchID: { type: sql.Int, value: batchId },
      FromDate: { type: sql.Date, value: range.fromDate },
      ToDate: { type: sql.Date, value: range.toDate },
      Rows: { type: sql.TVP, value: importTvps.poReceipt(rows) },
    });
    return toReplace(r[0]);
  }

  async writeTransfer(batchId: number, rows: TransferRecord[]) {
    const r = await this.exec.query<{ InsertedRows: number; UpdatedRows: number; KeptNewerRows: number }>('usp_Import_Transfer', {
      BatchID: { type: sql.Int, value: batchId },
      Rows: { type: sql.TVP, value: importTvps.transfer(rows) },
    });
    return {
      insertedRows: Number(r[0]?.InsertedRows ?? 0),
      updatedRows: Number(r[0]?.UpdatedRows ?? 0),
      keptNewerRows: Number(r[0]?.KeptNewerRows ?? 0),
    };
  }

  async writeForecast(batchId: number, week: number | null, rows: ForecastRecord[]) {
    const r = await this.exec.query<ReplaceRow>('usp_Import_Forecast', {
      BatchID: { type: sql.Int, value: batchId },
      Week: { type: sql.TinyInt, value: week },
      Rows: { type: sql.TVP, value: importTvps.forecast(rows) },
    });
    return toReplace(r[0]);
  }

  async writeQualityIssues(batchId: number, issues: QualityIssueWrite[]): Promise<number> {
    if (issues.length === 0) return 0; // không có cảnh báo: khỏi một vòng gọi SP
    const r = await this.exec.query<{ InsertedRows: number }>('usp_Import_WriteQualityIssues', {
      BatchID: { type: sql.Int, value: batchId },
      Issues: { type: sql.TVP, value: importTvps.issues(issues) },
    });
    return Number(r[0]?.InsertedRows ?? 0);
  }

  async getPreviousMovement(snapshotDate: string): Promise<{ previousDate: string | null; rows: MovementRecord[] }> {
    const [head, rows] = await this.exec.queryMulti('usp_Import_GetPreviousMovement', {
      SnapshotDate: { type: sql.Date, value: snapshotDate },
    });
    const n = (v: unknown) => Number(v);
    return {
      previousDate: dateOnly((head?.[0] as { PreviousDate?: Date | string | null } | undefined)?.PreviousDate),
      rows: (rows ?? []).map((m) => ({
        factoryId: n(m.FactoryID),
        materialId: n(m.MaterialID),
        qty: {
          begin: n(m.BeginQtyKg),
          receive: n(m.ReceiveQtyKg),
          wipIssue: n(m.WipIssueQtyKg),
          transferIn: n(m.TransferInQtyKg),
          transferOut: n(m.TransferOutQtyKg),
          adjust: n(m.AdjustQtyKg),
          closed: n(m.ClosedQtyKg),
        },
      })),
    };
  }

  async getReceiptsBetween(fromDate: string, toDate: string): Promise<PairQty[]> {
    const rows = await this.exec.query<{ FactoryID: number; MaterialID: number; ReceivedQtyKg: number | string }>('usp_Import_GetReceiptsBetween', {
      FromDate: { type: sql.Date, value: fromDate },
      ToDate: { type: sql.Date, value: toDate },
    });
    return rows.map((r) => ({ factoryId: Number(r.FactoryID), materialId: Number(r.MaterialID), qtyKg: Number(r.ReceivedQtyKg) }));
  }

  async writeAudit(entry: AuditEntry): Promise<void> {
    await this.exec.execute('usp_Audit_Write', {
      UserID: { type: sql.Int, value: entry.userId },
      Username: { type: sql.NVarChar(50), value: fit(entry.username, 50) },
      Action: { type: sql.NVarChar(50), value: entry.action },
      EntityType: { type: sql.NVarChar(50), value: fit(entry.entityType, 50) },
      EntityKey: { type: sql.NVarChar(100), value: fit(entry.entityKey, 100) },
      Result: { type: sql.NVarChar(10), value: entry.result },
      Detail: { type: sql.NVarChar(1000), value: fit(entry.detail, 1000) },
      IpAddress: { type: sql.NVarChar(45), value: fit(entry.ipAddress, 45) },
    });
  }
}

@Injectable()
export class SqlImportUnitOfWork implements ImportUnitOfWork {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  run<T>(work: (tx: ImportTransaction) => Promise<T>): Promise<T> {
    return this.procedures.withTransaction((exec) => work(new SqlImportTransaction(exec)));
  }
}
