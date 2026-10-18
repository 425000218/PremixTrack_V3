// Lớp 3: ghi Master Data — dựng 4 table-valued parameter rồi gọi usp_Import_MasterData (GV-03). Không quy tắc nghiệp vụ:
// dữ liệu đến đây đã được Service kiểm (validateMasterData), làm tròn Bao (kg), suy SupplierType.
// Cột của sql.Table phải đúng thứ tự, đúng kiểu với CREATE TYPE trong database/procedures/_types/.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import {
  MASTER_ENTITIES,
  type MasterDataImportRepository,
  type MasterDataWrite,
  type MasterEntity,
  type MasterEntityCounts,
  type MasterImportBatchInfo,
} from '../ports.js';

interface ResultRow {
  BatchID: number;
  Entity: string;
  InFile: number;
  Inserted: number;
  Updated: number;
  Reactivated: number;
  Deactivated: number;
}

/** Dựng TVP: tên kiểu (dbo.<Type>), cột (tên, kiểu), các dòng. */
function tvp(typeName: string, columns: [string, sql.ISqlType][], rows: (string | number | null)[][]): sql.Table {
  const table = new sql.Table(typeName);
  for (const [name, type] of columns) table.columns.add(name, type as never, { nullable: true });
  for (const row of rows) table.rows.add(...row);
  return table;
}

export function buildMasterTvps(data: MasterDataWrite) {
  return {
    Plants: tvp(
      'dbo.MasterPlantList',
      [
        ['FactoryCode', sql.NVarChar(10)],
        ['WarehouseCode', sql.NVarChar(10)],
        ['FactoryName', sql.NVarChar(200)],
        ['Region', sql.NVarChar(10)],
        ['PlantType', sql.NVarChar(20)],
      ],
      data.plants.map((p) => [p.factoryCode, p.warehouseCode, p.factoryName, p.region, p.plantType]),
    ),
    Items: tvp(
      'dbo.MasterItemList',
      [
        ['MaterialCode', sql.NVarChar(20)],
        ['MaterialName', sql.NVarChar(250)],
        ['Category', sql.NVarChar(50)],
        ['MaterialGroup', sql.NVarChar(20)],
        ['PackingSpec', sql.NVarChar(50)],
        ['BagKg', sql.Decimal(9, 0)],
        ['ItemType', sql.NVarChar(10)],
      ],
      data.items.map((i) => [i.materialCode, i.materialName, i.category, i.materialGroup, i.packingSpec, i.bagKg, i.itemType]),
    ),
    PlantItems: tvp(
      'dbo.MasterPlantItemList',
      [
        ['WarehouseCode', sql.NVarChar(10)],
        ['MaterialCode', sql.NVarChar(20)],
      ],
      data.plantItems.map((x) => [x.warehouseCode, x.materialCode]),
    ),
    Vendors: tvp(
      'dbo.MasterVendorList',
      [
        ['SupplierCode', sql.NVarChar(20)],
        ['SupplierName', sql.NVarChar(250)],
        ['VendorGroup', sql.NVarChar(20)],
        ['Country', sql.NVarChar(50)],
        ['SupplierType', sql.NVarChar(10)],
      ],
      data.vendors.map((v) => [v.supplierCode, v.supplierName, v.vendorGroup, v.country, v.supplierType]),
    ),
  };
}

@Injectable()
export class SqlMasterDataImportRepository implements MasterDataImportRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async importMasterData(data: MasterDataWrite, batch: MasterImportBatchInfo) {
    const t = buildMasterTvps(data);
    const rows = await this.procedures.query<ResultRow>('usp_Import_MasterData', {
      Plants: { type: sql.TVP, value: t.Plants },
      Items: { type: sql.TVP, value: t.Items },
      PlantItems: { type: sql.TVP, value: t.PlantItems },
      Vendors: { type: sql.TVP, value: t.Vendors },
      ImportDate: { type: sql.Date, value: batch.importDate },
      FileName: { type: sql.NVarChar(255), value: batch.fileName },
      FileChecksum: { type: sql.NVarChar(64), value: batch.fileChecksum },
      TotalRows: { type: sql.Int, value: batch.totalRows },
      ActorUserID: { type: sql.Int, value: batch.actorUserId },
      ActorUsername: { type: sql.NVarChar(50), value: batch.actorUsername.slice(0, 50) },
      IpAddress: { type: sql.NVarChar(45), value: batch.ipAddress?.slice(0, 45) ?? null },
    });
    const counts = {} as Record<MasterEntity, MasterEntityCounts>;
    for (const entity of MASTER_ENTITIES) {
      const r = rows.find((x) => x.Entity === entity);
      if (!r) throw new Error(`usp_Import_MasterData không trả số đếm của ${entity}`);
      counts[entity] = {
        inFile: r.InFile,
        inserted: r.Inserted,
        updated: r.Updated,
        reactivated: r.Reactivated,
        deactivated: r.Deactivated,
      };
    }
    return { batchId: rows[0].BatchID, counts };
  }
}
