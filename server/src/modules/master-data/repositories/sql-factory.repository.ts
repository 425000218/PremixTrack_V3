// Lớp 3: nhà máy — gọi usp_Factory_List qua ProcedureService (GV-03), tham số khai kiểu. Không chứa quy tắc nghiệp vụ.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { Factory, FactoryListFilter, FactoryRepository } from '../ports.js';

export interface FactoryRow {
  FactoryID: number;
  FactoryCode: string;
  WarehouseCode: string;
  FactoryName: string | null;
  Region: string;
  PlantType: string | null;
  IsActive: boolean;
}

export function toFactory(row: FactoryRow): Factory {
  return {
    factoryId: row.FactoryID,
    factoryCode: row.FactoryCode,
    warehouseCode: row.WarehouseCode,
    factoryName: row.FactoryName,
    region: row.Region,
    plantType: row.PlantType,
    isActive: Boolean(row.IsActive),
  };
}

@Injectable()
export class SqlFactoryRepository implements FactoryRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async list(filter: FactoryListFilter): Promise<{ items: Factory[]; totalItems: number }> {
    const [totalSet, rows] = await this.procedures.queryMulti('usp_Factory_List', {
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      Region: { type: sql.NVarChar(10), value: filter.region ?? null },
      IsActive: { type: sql.Bit, value: filter.isActive ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    });
    const totalItems = Number((totalSet?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0);
    return { items: ((rows ?? []) as unknown as FactoryRow[]).map(toFactory), totalItems };
  }
}
