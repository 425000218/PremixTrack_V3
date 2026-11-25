// Lớp 3: kế hoạch giao qua usp_DeliveryPlan_GetWeek, _PoOptions, _SaveWeek (GV-03), tham số khai kiểu.
// Chỉ đổi cột SQL sang trường của ports.ts, danh sách thay đổi sang TVP dbo.DeliveryPlanChangeList; không tính tấn, cảnh báo, đối chiếu (domain làm).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { PlanReceipt } from '../domain/reconcile.js';
import type {
  DeliveryPlanRepository,
  PlanChangeOp,
  PlanRowRecord,
  PlanSaveCommand,
  PlanSaveResult,
  PlanWeekData,
  PlanWeekFilter,
  PoOptionRecord,
} from '../ports.js';

type Row = Record<string, unknown>;

const str = (v: unknown): string | null => (v === null || v === undefined ? null : String(v));

/** Mốc DATETIME2(0) → ISO 8601 UTC (driver chạy useUTC = true, database.module.ts); gửi lại đúng chuỗi này là SP so khớp từng giây. */
const instant = (v: unknown): string | null => (v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v));

export function toPlanRow(r: Row): PlanRowRecord {
  return {
    planId: Number(r.PlanID),
    planDate: String(r.PlanDate).slice(0, 10),
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    supplierId: Number(r.SupplierID),
    supplierCode: String(r.SupplierCode),
    supplierName: String(r.SupplierName),
    supplierShortName: str(r.SupplierShortName),
    poNumber: str(r.PONumber),
    note: str(r.Note),
    plannedKg: Number(r.PlannedQtyKg),
  };
}

export function toReceipt(r: Row): PlanReceipt {
  return {
    factoryId: Number(r.FactoryID),
    materialId: Number(r.MaterialID),
    supplierId: Number(r.SupplierID),
    poNumber: String(r.PONumber),
    pagNumber: str(r.PAGNumber),
    inventoryDate: String(r.InventoryDate).slice(0, 10),
    receivedKg: Number(r.ReceivedQtyKg),
  };
}

/** TVP dbo.DeliveryPlanChangeList: Seq từ 1 theo thứ tự thay đổi. Cột đúng thứ tự, đúng kiểu với CREATE TYPE (database/procedures/_types/). */
export function changeTable(changes: readonly PlanChangeOp[]): sql.Table {
  const table = new sql.Table('dbo.DeliveryPlanChangeList');
  table.columns.add('Seq', sql.Int(), { nullable: false });
  table.columns.add('Op', sql.Char(1), { nullable: false });
  table.columns.add('PlanID', sql.BigInt(), { nullable: true });
  table.columns.add('PlanDate', sql.Date(), { nullable: true });
  table.columns.add('FactoryID', sql.Int(), { nullable: true });
  table.columns.add('MaterialID', sql.Int(), { nullable: true });
  table.columns.add('SupplierID', sql.Int(), { nullable: true });
  table.columns.add('PONumber', sql.NVarChar(30), { nullable: true });
  table.columns.add('PlannedQtyKg', sql.Decimal(18, 0), { nullable: true });
  table.columns.add('Note', sql.NVarChar(250), { nullable: true });
  changes.forEach((c, i) => {
    const seq = i + 1;
    if (c.op === 'D') table.rows.add(seq, 'D', c.planId, null, null, null, null, null, null, null);
    else if (c.op === 'U') table.rows.add(seq, 'U', c.planId, null, null, null, null, null, c.plannedKg, c.note);
    else table.rows.add(seq, 'I', null, c.row.planDate, c.row.factoryId, c.row.materialId, c.row.supplierId, c.row.poNumber, c.row.plannedKg, c.row.note);
  });
  return table;
}

@Injectable()
export class SqlDeliveryPlanRepository implements DeliveryPlanRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async getWeek(filter: PlanWeekFilter): Promise<PlanWeekData> {
    const [token, rows, receipts] = await this.procedures.queryMulti('usp_DeliveryPlan_GetWeek', {
      WeekStart: { type: sql.Date, value: filter.weekStart },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      SupplierID: { type: sql.Int, value: filter.supplierId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    });
    return {
      lastUpdatedAt: instant(token?.[0]?.LastUpdatedAt),
      rows: (rows ?? []).map((r) => toPlanRow(r as Row)),
      receipts: (receipts ?? []).map((r) => toReceipt(r as Row)),
    };
  }

  async poOptions(factoryId: number, materialId: number): Promise<PoOptionRecord[]> {
    const rows = await this.procedures.query<Row>('usp_DeliveryPlan_PoOptions', {
      FactoryID: { type: sql.Int, value: factoryId },
      MaterialID: { type: sql.Int, value: materialId },
    });
    return rows.map((r) => ({
      poNumber: String(r.PONumber),
      docType: str(r.DocType),
      supplierId: Number(r.SupplierID),
      supplierCode: String(r.SupplierCode),
      supplierName: String(r.SupplierName),
      supplierShortName: str(r.SupplierShortName),
      remainingKg: Number(r.RemainingQtyKg),
      createdDate: r.CreatedDate === null || r.CreatedDate === undefined ? null : String(r.CreatedDate).slice(0, 10),
    }));
  }

  async saveWeek(command: PlanSaveCommand): Promise<PlanSaveResult> {
    const [head, totals] = await this.procedures.queryMulti('usp_DeliveryPlan_SaveWeek', {
      WeekStart: { type: sql.Date, value: command.weekStart },
      FactoryID: { type: sql.Int, value: command.factoryId ?? null },
      MaterialID: { type: sql.Int, value: command.materialId ?? null },
      OnlyUserID: { type: sql.Int, value: command.onlyUserId },
      LastUpdatedAt: { type: sql.DateTime2(0), value: command.lastUpdatedAt === null ? null : new Date(command.lastUpdatedAt) },
      Changes: { type: sql.TVP, value: changeTable(command.changes) },
      ActorUserID: { type: sql.Int, value: command.actor.userId },
      ActorUsername: { type: sql.NVarChar(50), value: command.actor.username.slice(0, 50) },
      IpAddress: { type: sql.NVarChar(45), value: command.actor.ipAddress?.slice(0, 45) ?? null },
    });
    return {
      lastUpdatedAt: instant(head?.[0]?.LastUpdatedAt),
      changedCells: Number(head?.[0]?.ChangedCells ?? 0),
      poTotals: (totals ?? []).map((r) => ({
        factoryId: Number(r.FactoryID),
        factoryCode: String(r.FactoryCode),
        materialId: Number(r.MaterialID),
        materialCode: String(r.MaterialCode),
        poNumber: String(r.PONumber),
        snapshotDate: String(r.SnapshotDate).slice(0, 10),
        plannedAfterKg: Number(r.PlannedAfterKg),
        remainingKg: Number(r.RemainingKg),
      })),
    };
  }
}
