// Lớp 3: đề nghị điều chuyển qua usp_TransferRequest_LoadSuggestionData, _List, _GetForExport, _Create, _ChangeStatus, _ListMatchCandidates (GV-03),
// tham số khai kiểu. Chỉ đổi cột SQL sang trường của ports.ts, ngày DATE sang 'YYYY-MM-DD'; không tính dư, không sinh mã, không kiểm trạng thái (SP làm).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { NewTransferRequest, TransferRequestStatus } from '../domain/requestRules.js';
import type {
  CreatedTransferRequest,
  MatchCandidateLine,
  SuggestionData,
  TransferRequestListFilter,
  TransferRequestRecord,
  TransferRequestRepository,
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
      SortColumn: { type: sql.NVarChar(30), value: filter.sort ?? 'createdAt' },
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

  async create(input: NewTransferRequest, requestDate: string, actor: AuditActor): Promise<CreatedTransferRequest> {
    const rows = await this.procedures.query<{ TransferRequestID: number; RequestCode: string }>('usp_TransferRequest_Create', {
      RequestDate: { type: sql.Date, value: requestDate },
      FromFactoryID: { type: sql.Int, value: input.fromFactoryId },
      ToFactoryID: { type: sql.Int, value: input.toFactoryId },
      MaterialID: { type: sql.Int, value: input.materialId },
      RequestedQtyKg: { type: sql.Decimal(18, 0), value: input.requestedQtyKg },
      NeedByDate: { type: sql.Date, value: input.needByDate },
      ...actorParams(actor),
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
}
