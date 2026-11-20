// Lớp 3: R5 đọc PO Pending, kế hoạch sau ngày chốt và xu hướng qua usp_Report_PoTracking, cấu hình tuổi PO qua usp_Config_Get (GV-03),
// tham số khai kiểu. Không tính tuổi, không kiểm phạm vi (Service làm); chỉ đổi cột SQL sang trường của domain.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { PoLine, PoPlannedAfter, PoTrendPoint } from '../domain/poTracking.js';
import {
  type PoAgeConfig,
  type PoTrackingData,
  type PoTrackingFilter,
  type PoTrackingRepository,
} from '../po-tracking.ports.js';
import { dateOnly, readLatestSnapshotDate } from './sql-inbound-schedule.repository.js';

type Raw = Record<string, unknown>;
const num = (v: unknown) => Number(v);
const str = (v: unknown) => String(v);

export function toPoLine(r: Raw): PoLine {
  return {
    docType: str(r.DocType),
    poNumber: str(r.PONumber),
    factoryId: num(r.FactoryID),
    factoryCode: str(r.FactoryCode),
    factoryName: r.FactoryName === null || r.FactoryName === undefined ? null : str(r.FactoryName),
    supplierId: num(r.SupplierID),
    supplierCode: str(r.SupplierCode),
    supplierName: str(r.SupplierName),
    materialId: num(r.MaterialID),
    materialCode: str(r.MaterialCode),
    materialName: str(r.MaterialName),
    orderedQtyKg: num(r.OrderedQtyKg),
    receivedQtyKg: num(r.ReceivedQtyKg),
    remainingQtyKg: num(r.RemainingQtyKg),
    // Cột DeliveryDate của file PO Pending chính là ngày tạo PO (BR-19c).
    createdDate: dateOnly(r.DeliveryDate),
  };
}

export function toPoPlanned(r: Raw): PoPlannedAfter {
  return { poNumber: str(r.PONumber), factoryId: num(r.FactoryID), materialId: num(r.MaterialID), plannedQtyKg: num(r.PlannedQtyKg) };
}

export function toPoTrendPoint(r: Raw): PoTrendPoint {
  return {
    snapshotDate: dateOnly(r.SnapshotDate) ?? '',
    supplierId: num(r.SupplierID),
    supplierCode: str(r.SupplierCode),
    supplierName: str(r.SupplierName),
    remainingQtyKg: num(r.RemainingQtyKg),
  };
}

@Injectable()
export class SqlPoTrackingRepository implements PoTrackingRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(filter: PoTrackingFilter): Promise<PoTrackingData> {
    const sets = (await this.procedures.queryMulti('usp_Report_PoTracking', {
      SnapshotDate: { type: sql.Date, value: filter.snapshotDate },
      TrendFrom: { type: sql.Date, value: filter.trendFrom },
      TrendTo: { type: sql.Date, value: filter.trendTo },
      FactoryID: { type: sql.Int, value: filter.factoryId },
      SupplierID: { type: sql.Int, value: filter.supplierId },
      MaterialID: { type: sql.Int, value: filter.materialId },
      Search: { type: sql.NVarChar(100), value: filter.search },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    })) as unknown as Raw[][];
    const [head = [], lines = [], planned = [], trend = []] = sets;
    return {
      snapshotDate: dateOnly(head[0]?.SnapshotDate),
      lines: lines.map(toPoLine),
      planned: planned.map(toPoPlanned),
      trend: trend.map(toPoTrendPoint),
    };
  }

  latestSnapshotDate(): Promise<string | null> {
    return readLatestSnapshotDate(this.procedures);
  }

  async poAgeConfig(): Promise<PoAgeConfig> {
    const rows = await this.procedures.query<Raw>('usp_Config_Get');
    return {
      poLateMonths: num(rows[0]?.PoLateMonths ?? 3),
      poAgeReference: str(rows[0]?.PoAgeReference) === 'TODAY' ? 'TODAY' : 'SNAPSHOT',
    };
  }
}
