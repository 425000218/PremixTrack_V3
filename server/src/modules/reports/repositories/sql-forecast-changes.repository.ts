// Lớp 3: R4 Biến động dự báo gọi usp_Report_ForecastMonths và usp_Report_ForecastChanges (GV-03) qua `queryMulti`, tham số khai kiểu; ngày chốt C
// mặc định qua `readLatestSnapshotDate` (dùng chung các báo cáo). Không tính gì, không kiểm phạm vi (Service làm); chỉ đổi cột SQL sang trường của domain.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { ForecastLine } from '../domain/forecastChanges.js';
import type { ForecastSelectionRaw, ForecastVersionRef } from '../../position/domain/forecastSelection.js';
import type { ForecastChangesData, ForecastChangesFilter, ForecastChangesRepository, ForecastMonthRow } from '../forecast-changes.ports.js';
import { dateOnly, readLatestSnapshotDate } from './sql-inbound-schedule.repository.js';

type Raw = Record<string, unknown>;

export function toForecastLine(r: Raw): ForecastLine {
  return {
    versionDate: dateOnly(r.VersionDate) ?? '',
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: r.FactoryName === null || r.FactoryName === undefined ? null : String(r.FactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    forecastQtyKg: Number(r.ForecastQtyKg),
  };
}

export function toForecastSelection(r: Raw): ForecastSelectionRaw {
  return {
    selectionId: Number(r.SelectionID),
    factoryId: Number(r.FactoryID),
    versionDate: dateOnly(r.VersionDate),
    effectiveDate: dateOnly(r.EffectiveDate) ?? '',
  };
}

export function toForecastVersion(r: Raw): ForecastVersionRef {
  return { factoryId: Number(r.FactoryID), versionDate: dateOnly(r.VersionDate) ?? '' };
}

@Injectable()
export class SqlForecastChangesRepository implements ForecastChangesRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(filter: ForecastChangesFilter): Promise<ForecastChangesData> {
    const params: ProcParams = {
      PeriodMonth: { type: sql.Date, value: filter.periodMonth },
      FactoryID: { type: sql.Int, value: filter.factoryId },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    };
    const sets = (await this.procedures.queryMulti('usp_Report_ForecastChanges', params)) as unknown as Raw[][];
    const [head = [], lines = [], selections = [], versions = []] = sets;
    return {
      snapshotDate: dateOnly(head[0]?.SnapshotDate),
      lines: lines.map(toForecastLine),
      selections: selections.map(toForecastSelection),
      versions: versions.map(toForecastVersion),
    };
  }

  async months(onlyUserId: number | null): Promise<ForecastMonthRow[]> {
    const rows = await this.procedures.query<Raw>('usp_Report_ForecastMonths', { OnlyUserID: { type: sql.Int, value: onlyUserId } });
    return rows.map((r) => ({ periodMonth: dateOnly(r.PeriodMonth) ?? '', versionCount: Number(r.VersionCount) }));
  }

  latestSnapshotDate(): Promise<string | null> {
    return readLatestSnapshotDate(this.procedures);
  }
}
