// Lớp 3: đọc TO qua usp_Transfer_List và usp_Transfer_GetByNumber (GV-03), tham số khai kiểu. Không tính trạng thái,
// không kiểm phạm vi (Service làm). Chuyển cột SQL sang tên trường của API và ngày DATE sang chuỗi YYYY-MM-DD.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { TransferContext, TransferLine, TransferListFilter, TransferRepository } from '../ports.js';

export interface TransferRow {
  TransferID: number;
  TransferNumber: string;
  MaterialID: number;
  MaterialCode: string;
  MaterialName: string;
  Category: string;
  MaterialGroup: string;
  FromFactoryID: number;
  FromFactoryCode: string;
  ToFactoryID: number;
  ToFactoryCode: string;
  TransferStatus: TransferLine['transferStatus'];
  ShippedDate: Date | string | null;
  ReceivedDate: Date | string | null;
  TransferQtyKg: number | string;
  ShippedQtyKg: number | string;
  ReceivedQtyKg: number | string;
  PostedQtyKg: number | string;
  BatchID: number;
  BatchSnapshotDate: Date | string;
  BatchImportedAt: Date | string;
}

/** Ngày SQL (DATE) → 'YYYY-MM-DD'. Driver mssql trả Date ở UTC nửa đêm, hoặc chuỗi tùy cấu hình. */
export function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (typeof value === 'string') return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

function instant(value: Date | string): string {
  return typeof value === 'string' ? value : value.toISOString();
}

export function toTransferLine(row: TransferRow): TransferLine {
  return {
    transferId: Number(row.TransferID),
    transferNumber: row.TransferNumber,
    materialId: Number(row.MaterialID),
    materialCode: row.MaterialCode,
    materialName: row.MaterialName,
    category: row.Category,
    materialGroup: row.MaterialGroup,
    fromFactoryId: Number(row.FromFactoryID),
    fromFactoryCode: row.FromFactoryCode,
    toFactoryId: Number(row.ToFactoryID),
    toFactoryCode: row.ToFactoryCode,
    transferStatus: row.TransferStatus,
    shippedDate: dateOnly(row.ShippedDate),
    receivedDate: dateOnly(row.ReceivedDate),
    transferQtyKg: Number(row.TransferQtyKg),
    shippedQtyKg: Number(row.ShippedQtyKg),
    receivedQtyKg: Number(row.ReceivedQtyKg),
    postedQtyKg: Number(row.PostedQtyKg),
    batchId: Number(row.BatchID),
    batchSnapshotDate: dateOnly(row.BatchSnapshotDate) ?? '',
    batchImportedAt: instant(row.BatchImportedAt),
  };
}

interface ContextRow {
  SnapshotDate: Date | string | null;
  TransitAlertDays: number | string;
}

function toContext(row: ContextRow | undefined): TransferContext {
  return {
    snapshotDate: row ? dateOnly(row.SnapshotDate) : null,
    transitAlertDays: Number(row?.TransitAlertDays ?? 7),
  };
}

@Injectable()
export class SqlTransferRepository implements TransferRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(filter: TransferListFilter) {
    const params: ProcParams = {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      Status: { type: sql.NVarChar(10), value: filter.status ?? null },
      FromFactoryID: { type: sql.Int, value: filter.fromFactoryId ?? null },
      ToFactoryID: { type: sql.Int, value: filter.toFactoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      Category: { type: sql.NVarChar(50), value: filter.category ?? null },
      MaterialGroup: { type: sql.NVarChar(20), value: filter.materialGroup ?? null },
      ShippedFrom: { type: sql.Date, value: filter.shippedFrom ?? null },
      ShippedTo: { type: sql.Date, value: filter.shippedTo ?? null },
      InTransitOnly: { type: sql.Bit, value: filter.inTransitOnly ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    };
    const [totalSet, rows] = await this.procedures.queryMulti('usp_Transfer_List', params);
    const head = totalSet?.[0] as unknown as (ContextRow & { TotalItems: number }) | undefined;
    return {
      items: ((rows ?? []) as unknown as TransferRow[]).map(toTransferLine),
      totalItems: Number(head?.TotalItems ?? 0),
      context: toContext(head),
    };
  }

  async findLines(transferNumber: string) {
    const params: ProcParams = { TransferNumber: { type: sql.NVarChar(30), value: transferNumber } };
    const [contextSet, rows] = await this.procedures.queryMulti('usp_Transfer_GetByNumber', params);
    return {
      lines: ((rows ?? []) as unknown as TransferRow[]).map(toTransferLine),
      context: toContext(contextSet?.[0] as unknown as ContextRow | undefined),
    };
  }
}
