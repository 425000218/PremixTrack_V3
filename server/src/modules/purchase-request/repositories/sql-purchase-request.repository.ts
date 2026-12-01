// Lớp 3: đề nghị mua qua usp_PurchaseRequest_List, _Create, _ChangeStatus, _GetForExport (GV-03), tham số khai kiểu.
// Chỉ đổi cột SQL sang trường của ports.ts, ngày DATE sang 'YYYY-MM-DD', dòng tạo sang TVP; không sinh mã, không kiểm trạng thái (SP làm).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type { NewRequestLine, RequestStatus } from '../domain/requestRules.js';
import type { CreatedRequest, PurchaseRequestRecord, PurchaseRequestRepository, RequestListFilter } from '../ports.js';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Cột DATE → 'YYYY-MM-DD'. Driver mssql chạy useUTC = true nên Date là nửa đêm UTC (database.module.ts). */
function sqlDate(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString().slice(0, 10) : String(v).slice(0, 10);
}

const instant = (v: unknown): string => (v instanceof Date ? v.toISOString() : String(v));

export function toRequestRecord(r: Row): PurchaseRequestRecord {
  return {
    requestId: Number(r.RequestID),
    requestCode: String(r.RequestCode),
    requestDate: sqlDate(r.RequestDate) ?? '',
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: str(r.FactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    supplierId: r.SupplierID === null || r.SupplierID === undefined ? null : Number(r.SupplierID),
    supplierCode: str(r.SupplierCode),
    supplierName: str(r.SupplierName),
    supplierShortName: str(r.SupplierShortName),
    requestedQtyKg: Number(r.RequestedQtyKg),
    needByDate: sqlDate(r.NeedByDate),
    requestStatus: String(r.RequestStatus) as RequestStatus,
    matchedPoNumber: str(r.MatchedPONumber),
    createdByName: String(r.CreatedByName),
    createdAt: instant(r.CreatedAt),
  };
}

function actorParams(actor: AuditActor): ProcParams {
  return {
    ActorUserID: { type: sql.Int, value: actor.userId },
    ActorUsername: { type: sql.NVarChar(50), value: actor.username.slice(0, 50) },
    IpAddress: { type: sql.NVarChar(45), value: actor.ipAddress?.slice(0, 45) ?? null },
  };
}

/** TVP dbo.PurchaseRequestLineList: Seq từ 1 theo thứ tự người dùng gửi (CREATE TYPE ở database/procedures/_types/). Cột đúng thứ tự, đúng kiểu với CREATE TYPE. */
export function lineTable(lines: readonly NewRequestLine[]): sql.Table {
  const table = new sql.Table('dbo.PurchaseRequestLineList');
  table.columns.add('Seq', sql.Int(), { nullable: false });
  table.columns.add('FactoryID', sql.Int(), { nullable: false });
  table.columns.add('MaterialID', sql.Int(), { nullable: false });
  table.columns.add('SupplierID', sql.Int(), { nullable: true });
  table.columns.add('RequestedQtyKg', sql.Decimal(18, 0), { nullable: false });
  table.columns.add('NeedByDate', sql.Date(), { nullable: true });
  lines.forEach((l, i) => table.rows.add(i + 1, l.factoryId, l.materialId, l.supplierId, l.requestedQtyKg, l.needByDate));
  return table;
}

/** TVP dbo.IdList (danh sách RequestID cho usp_PurchaseRequest_GetForExport). */
export function idTable(ids: readonly number[]): sql.Table {
  const table = new sql.Table('dbo.IdList');
  table.columns.add('Id', sql.Int(), { nullable: false });
  for (const id of ids) table.rows.add(id);
  return table;
}

@Injectable()
export class SqlPurchaseRequestRepository implements PurchaseRequestRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  private async query(filter: Partial<RequestListFilter> & Pick<RequestListFilter, 'onlyUserId'>): Promise<{ items: PurchaseRequestRecord[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_PurchaseRequest_List', {
      RequestID: { type: sql.Int, value: filter.requestId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      Status: { type: sql.NVarChar(10), value: filter.status ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      DateFrom: { type: sql.Date, value: filter.dateFrom ?? null },
      DateTo: { type: sql.Date, value: filter.dateTo ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort ?? 'requestCode' },
      SortDesc: { type: sql.Bit, value: (filter.order ?? 'desc') === 'desc' },
      Offset: { type: sql.Int, value: filter.offset ?? 0 },
      Limit: { type: sql.Int, value: filter.limit ?? null },
    });
    return {
      items: (rows ?? []).map((r) => toRequestRecord(r as Row)),
      totalItems: Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  list(filter: RequestListFilter) {
    return this.query(filter);
  }

  async findById(requestId: number): Promise<PurchaseRequestRecord | null> {
    const { items } = await this.query({ requestId, onlyUserId: null });
    return items[0] ?? null;
  }

  async getByIds(ids: readonly number[], onlyUserId: number | null): Promise<PurchaseRequestRecord[]> {
    const rows = await this.procedures.query<Row>('usp_PurchaseRequest_GetForExport', {
      Ids: { type: sql.TVP, value: idTable(ids) },
      OnlyUserID: { type: sql.Int, value: onlyUserId },
    });
    return rows.map(toRequestRecord);
  }

  async create(lines: readonly NewRequestLine[], requestDate: string, actor: AuditActor): Promise<CreatedRequest[]> {
    const rows = await this.procedures.query<{ RequestID: number; RequestCode: string }>('usp_PurchaseRequest_Create', {
      Lines: { type: sql.TVP, value: lineTable(lines) },
      RequestDate: { type: sql.Date, value: requestDate },
      ...actorParams(actor),
    });
    return rows.map((r) => ({ requestId: Number(r.RequestID), requestCode: String(r.RequestCode) }));
  }

  async changeStatus(requestId: number, status: string, poNumber: string | null, actor: AuditActor): Promise<void> {
    await this.procedures.query('usp_PurchaseRequest_ChangeStatus', {
      RequestID: { type: sql.Int, value: requestId },
      NewStatus: { type: sql.NVarChar(10), value: status },
      PONumber: { type: sql.NVarChar(30), value: poNumber },
      ...actorParams(actor),
    });
  }
}
