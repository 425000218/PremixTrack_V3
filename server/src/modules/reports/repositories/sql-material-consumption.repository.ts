// Lớp 3: R3 Tiêu hao gọi usp_Report_MaterialConsumption (GV-03) qua `queryMulti`, tham số khai kiểu; ngày chốt C mặc định qua
// `readLatestSnapshotDate` (dùng chung R1, R2). Không tính gì, không kiểm phạm vi (Service làm); chỉ đổi cột SQL sang trường của domain.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { ConsumptionForecastLine, ConsumptionForecastSelection, ConsumptionMovement } from '../domain/materialConsumption.js';
import type { MaterialConsumptionData, MaterialConsumptionFilter, MaterialConsumptionRepository } from '../material-consumption.ports.js';
import { dateOnly, readLatestSnapshotDate } from './sql-inbound-schedule.repository.js';

type Raw = Record<string, unknown>;

export function toConsumptionMovement(r: Raw): ConsumptionMovement {
  return {
    snapshotDate: dateOnly(r.SnapshotDate) ?? '',
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: r.FactoryName === null || r.FactoryName === undefined ? null : String(r.FactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    category: String(r.Category),
    materialGroup: String(r.MaterialGroup),
    wipIssueQtyKg: Number(r.WipIssueQtyKg),
  };
}

export function toConsumptionForecast(r: Raw): ConsumptionForecastLine {
  return {
    periodMonth: dateOnly(r.PeriodMonth) ?? '',
    versionDate: dateOnly(r.VersionDate) ?? '',
    factoryId: Number(r.FactoryID),
    materialId: Number(r.MaterialID),
    forecastQtyKg: Number(r.ForecastQtyKg),
  };
}

export function toConsumptionSelection(r: Raw): ConsumptionForecastSelection {
  return {
    selectionId: Number(r.SelectionID),
    periodMonth: dateOnly(r.PeriodMonth) ?? '',
    factoryId: Number(r.FactoryID),
    versionDate: dateOnly(r.VersionDate),
    effectiveDate: dateOnly(r.EffectiveDate) ?? '',
  };
}

@Injectable()
export class SqlMaterialConsumptionRepository implements MaterialConsumptionRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(filter: MaterialConsumptionFilter): Promise<MaterialConsumptionData> {
    const params: ProcParams = {
      From: { type: sql.Date, value: filter.from },
      To: { type: sql.Date, value: filter.to },
      FactoryID: { type: sql.Int, value: filter.factoryId },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      Category: { type: sql.NVarChar(50), value: filter.category ?? null },
      MaterialGroup: { type: sql.NVarChar(20), value: filter.materialGroup ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    };
    const sets = (await this.procedures.queryMulti('usp_Report_MaterialConsumption', params)) as unknown as Raw[][];
    const [head = [], movements = [], forecasts = [], selections = []] = sets;
    return {
      snapshotDate: dateOnly(head[0]?.SnapshotDate),
      movements: movements.map(toConsumptionMovement),
      forecasts: forecasts.map(toConsumptionForecast),
      selections: selections.map(toConsumptionSelection),
    };
  }

  latestSnapshotDate(): Promise<string | null> {
    return readLatestSnapshotDate(this.procedures);
  }
}
