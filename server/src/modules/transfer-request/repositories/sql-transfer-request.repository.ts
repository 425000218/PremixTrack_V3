// Lớp 3: đề nghị điều chuyển qua usp_TransferRequest_LoadSuggestionData, _List, _GetForExport, _Create, _ChangeStatus, _ListMatchCandidates,
// _BeginApprove, _ConfirmErpTransfer, _LogErpFailure, _GetTimeline (GV-03),
// tham số khai kiểu. Chỉ đổi cột SQL sang trường của ports.ts, ngày DATE sang 'YYYY-MM-DD'; không tính dư, không sinh mã, không kiểm trạng thái (SP làm).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { NewTransferRequest, TransferRequestStatus } from '../domain/requestRules.js';
import type {
  CreatedTransferRequest,
  CreateTransferRequestOptions,
  ErpFailureLog,
  ErpTransferReceipt,
  MatchCandidateLine,
  SuggestionData,
  TransferRequestListFilter,
  TransferRequestRecord,
  TransferRequestRepository,
  TransferRequestTimelineData,
} from '../ports.js';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Cột DATE → 'YYYY-MM-DD'. Driver mssql chạy useUTC = true nên Date là nửa đêm UTC (database.module.ts). */
function sqlDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
}

const instant = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));

export function toTransferRequestRecord(r: Row): TransferRequestRecord {
  return {
    transferRequestId: Number(r.TransferRequestID),
    requestCode: String(r.RequestCode),
    requestDate: sqlDate(r.RequestDate) ?? '',
    fromFactoryId: Number(r.FromFactoryID),
    fromFactoryCode: String(r.FromFactoryCode),
    fromFactoryName: str(r.FromFactoryName),
    toFactoryId: Number(r.ToFactoryID),
    toFactoryCode: String(r.ToFactoryCode),
    toFactoryName: str(r.ToFactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    requestedQtyKg: Number(r.RequestedQtyKg),
    needByDate: sqlDate(r.NeedByDate) ?? '',
    requestStatus: String(r.RequestStatus) as TransferRequestStatus,
    matchedTransferNumber: str(r.MatchedTransferNumber),
    createdByName: String(r.CreatedByName),
    createdAt: instant(r.CreatedAt),
    plannedShipDate: sqlDate(r.PlannedShipDate),
  };
}

export function toMatchCandidate(r: Row): MatchCandidateLine {
  return {
    transferId: Number(r.TransferID),
    transferNumber: String(r.TransferNumber),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    fromFactoryId: Number(r.FromFactoryID),
    fromFactoryCode: String(r.FromFactoryCode),
    toFactoryId: Number(r.ToFactoryID),
    toFactoryCode: String(r.ToFactoryCode),
    transferStatus: String(r.TransferStatus),
    shippedDate: sqlDate(r.ShippedDate),
    receivedDate: sqlDate(r.ReceivedDate),
    transferQtyKg: Number(r.TransferQtyKg),
    shippedQtyKg: Number(r.ShippedQtyKg),
    receivedQtyKg: Number(r.ReceivedQtyKg),
    batchId: Number(r.BatchID),
    batchSnapshotDate: sqlDate(r.BatchSnapshotDate) ?? '',
    batchImportedAt: instant(r.BatchImportedAt),
  };
}

function actorParams(actor: AuditActor): ProcParams {
  return {
    ActorUserID: { type: sql.Int, value: actor.userId },
    ActorUsername: { type: sql.NVarChar(50), value: actor.username.slice(0, 50) },
    IpAddress: { type: sql.NVarChar(45), value: actor.ipAddress?.slice(0, 45) ?? null },
  };
}

/** TVP dbo.IdList (danh sách TransferRequestID cho usp_TransferRequest_GetForExport). */
export function idTable(ids: readonly number[]): sql.Table {
  const table = new sql.Table('dbo.IdList');
  table.columns.add('Id', sql.Int(), { nullable: false });
  for (const id of ids) table.rows.add(id);
  return table;
}

@Injectable()
export class SqlTransferRequestRepository implements TransferRequestRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async loadSuggestionData(snapshotDate: string, materialId: number): Promise<SuggestionData> {
    const [pairs, sentOut, sentIn] = await this.procedures.queryMulti('usp_TransferRequest_LoadSuggestionData', {
      SnapshotDate: { type: sql.Date, value: snapshotDate },
      MaterialID: { type: sql.Int, value: materialId },
    });
    const total = (r: Row) => ({ factoryId: Number(r.FactoryID), sentKg: Number(r.SentQtyKg) });
    return {
      pairs: ((pairs ?? []) as Row[]).map((r) => ({
        factoryId: Number(r.FactoryID),
        factoryCode: String(r.FactoryCode),
        factoryName: str(r.FactoryName),
        sohKg: r.SohQtyKg === null || r.SohQtyKg === undefined ? null : Number(r.SohQtyKg),
      })),
      sentOut: ((sentOut ?? []) as Row[]).map(total),
      sentIn: ((sentIn ?? []) as Row[]).map(total),
    };
  }

  private async query(filter: Partial<TransferRequestListFilter> & Pick<TransferRequestListFilter, 'onlyUserId'>): Promise<{ items: TransferRequestRecord[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_TransferRequest_List', {
      TransferRequestID: { type: sql.Int, value: filter.transferRequestId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      Status: { type: sql.NVarChar(10), value: filter.status ?? null },
      FromFactoryID: { type: sql.Int, value: filter.fromFactoryId ?? null },
      ToFactoryID: { type: sql.Int, value: filter.toFactoryId ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      DateFrom: { type: sql.Date, value: filter.dateFrom ?? null },
      DateTo: { type: sql.Date, value: filter.dateTo ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(30), value: filter.sort ?? 'requestCode' },
      SortDesc: { type: sql.Bit, value: (filter.order ?? 'desc') === 'desc' },
      Offset: { type: sql.Int, value: filter.offset ?? 0 },
      Limit: { type: sql.Int, value: filter.limit ?? null },
    });
    return {
      items: ((rows ?? []) as Row[]).map(toTransferRequestRecord),
      totalItems: Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  list(filter: TransferRequestListFilter) {
    return this.query(filter);
  }

  async findById(transferRequestId: number): Promise<TransferRequestRecord | null> {
    const { items } = await this.query({ transferRequestId, onlyUserId: null });
    return items[0] ?? null;
  }

  async getByIds(ids: readonly number[], onlyUserId: number | null): Promise<TransferRequestRecord[]> {
    const rows = await this.procedures.query<Row>('usp_TransferRequest_GetForExport', {
      Ids: { type: sql.TVP, value: idTable(ids) },
      OnlyUserID: { type: sql.Int, value: onlyUserId },
    });
    return rows.map(toTransferRequestRecord);
  }

  async create(input: NewTransferRequest, requestDate: string, actor: AuditActor, options: CreateTransferRequestOptions = {}): Promise<CreatedTransferRequest> {
    const rows = await this.procedures.query<{ TransferRequestID: number; RequestCode: string }>('usp_TransferRequest_Create', {
      RequestDate: { type: sql.Date, value: requestDate },
      FromFactoryID: { type: sql.Int, value: input.fromFactoryId },
      ToFactoryID: { type: sql.Int, value: input.toFactoryId },
      MaterialID: { type: sql.Int, value: input.materialId },
      RequestedQtyKg: { type: sql.Decimal(18, 0), value: input.requestedQtyKg },
      NeedByDate: { type: sql.Date, value: input.needByDate },
      ...actorParams(actor),
      ExpectedSentOutKg: { type: sql.Decimal(18, 0), value: options.expectedSentOutKg ?? null },
      AuditContext: { type: sql.NVarChar(400), value: options.auditContext ?? null },
    });
    return { transferRequestId: Number(rows[0].TransferRequestID), requestCode: String(rows[0].RequestCode) };
  }

  async changeStatus(transferRequestId: number, status: string, transferNumber: string | null, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_TransferRequest_ChangeStatus', {
      TransferRequestID: { type: sql.Int, value: transferRequestId },
      NewStatus: { type: sql.NVarChar(10), value: status },
      TransferNumber: { type: sql.NVarChar(30), value: transferNumber },
      ...actorParams(actor),
    });
  }

  async listMatchCandidates(transferRequestId: number): Promise<MatchCandidateLine[]> {
    const rows = await this.procedures.query<Row>('usp_TransferRequest_ListMatchCandidates', {
      TransferRequestID: { type: sql.Int, value: transferRequestId },
    });
    return rows.map(toMatchCandidate);
  }

  async beginApprove(transferRequestId: number, plannedShipDate: string, actor: AuditActor): Promise<TransferRequestRecord> {
    await this.procedures.query('usp_TransferRequest_BeginApprove', {
      TransferRequestID: { type: sql.Int, value: transferRequestId },
      PlannedShipDate: { type: sql.Date, value: plannedShipDate },
      ...actorParams(actor),
    });
    const record = await this.findById(transferRequestId);
    if (!record) throw new Error(`Không đọc lại được đề nghị ${transferRequestId} sau BeginApprove`);
    return record;
  }

  async confirmErpTransfer(transferRequestId: number, receipt: ErpTransferReceipt, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_TransferRequest_ConfirmErpTransfer', {
      TransferRequestID: { type: sql.Int, value: transferRequestId },
      TransferNumber: { type: sql.NVarChar(30), value: receipt.order.transferNumber },
      TransactionDate: { type: sql.Date, value: receipt.transactionDate },
      PlannedShipDate: { type: sql.Date, value: receipt.order.plannedShipDate },
      IdempotentReplay: { type: sql.Bit, value: receipt.idempotentReplay },
      ...actorParams(actor),
    });
  }

  async logErpFailure(transferRequestId: number, failure: ErpFailureLog, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_TransferRequest_LogErpFailure', {
      TransferRequestID: { type: sql.Int, value: transferRequestId },
      ErrorCode: { type: sql.NVarChar(50), value: failure.errorCode },
      ErpErrorCode: { type: sql.NVarChar(50), value: failure.erpErrorCode },
      TransferNumber: { type: sql.NVarChar(30), value: failure.transferNumber },
      ...actorParams(actor),
    });
  }

  async getTimeline(transferRequestId: number): Promise<TransferRequestTimelineData> {
    const [requestSet, auditSet, transferSet] = await this.procedures.queryMulti('usp_TransferRequest_GetTimeline', {
      TransferRequestID: { type: sql.Int, value: transferRequestId },
    });
    const r = (requestSet?.[0] ?? {}) as Row;
    const t = transferSet?.[0] as Row | undefined;
    return {
      // Tập 1 không có tên nhà máy; dòng thời gian chỉ dùng mã nhà máy và id để kiểm phạm vi.
      request: toTransferRequestRecord(r),
      audit: ((auditSet ?? []) as Row[]).map((a) => ({
        auditId: Number(a.AuditID),
        occurredAt: instant(a.OccurredAt),
        username: String(a.Username),
        action: String(a.Action),
        result: String(a.Result),
        detail: str(a.Detail),
      })),
      transfer: t ? { shippedDate: sqlDate(t.ShippedDate), receivedDate: sqlDate(t.ReceivedDate) } : null,
    };
  }
}
