// Lớp 3: file chốt dự báo qua usp_Forecast_ListVersions, usp_Forecast_ListSelections, usp_Forecast_SelectFinal và
// usp_Position_ListSnapshotDates (GV-03), tham số khai kiểu. Không quy tắc nghiệp vụ; chỉ đổi cột SQL sang trường của API,
// ngày DATE sang YYYY-MM-DD, thời điểm sang ISO UTC. Nhãn "đang dùng" và quy tắc chọn nằm ở domain, không ở đây (G3).
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { AuditActor } from '../../auth/ports.js';
import type {
  ForecastSelectionRow,
  ForecastVersionFilter,
  ForecastVersionRepository,
  ForecastVersionRow,
  NewForecastSelection,
} from '../ports.js';
import { dateOnly, instant } from './tvp.js';

interface VersionSqlRow {
  PeriodMonth: Date | string;
  FactoryID: number;
  FactoryCode: string;
  FactoryName: string | null;
  VersionDate: Date | string;
  ForecastWeek: number | null;
  BatchID: number;
  FileName: string;
  ImportedAt: Date | string;
  ImportedByUsername: string;
  ImportedByName: string;
  PairCount: number;
  TotalKg: number | string;
}

interface SelectionSqlRow {
  SelectionID: number;
  PeriodMonth: Date | string;
  FactoryID: number;
  FactoryCode: string;
  FactoryName: string | null;
  VersionDate: Date | string | null;
  EffectiveDate: Date | string;
  Reason: string | null;
  SelectedByUsername: string;
  SelectedByName: string;
  SelectedAt: Date | string;
}

export function toVersionRow(r: VersionSqlRow): ForecastVersionRow {
  return {
    periodMonth: dateOnly(r.PeriodMonth) ?? '',
    factoryId: Number(r.FactoryID),
    factoryCode: r.FactoryCode,
    factoryName: r.FactoryName,
    versionDate: dateOnly(r.VersionDate) ?? '',
    forecastWeek: r.ForecastWeek === null || r.ForecastWeek === undefined ? null : Number(r.ForecastWeek),
    batchId: Number(r.BatchID),
    fileName: r.FileName,
    importedAt: instant(r.ImportedAt),
    importedByUsername: r.ImportedByUsername,
    importedByName: r.ImportedByName,
    pairCount: Number(r.PairCount),
    totalKg: Number(r.TotalKg),
  };
}

export function toSelectionRow(r: SelectionSqlRow): ForecastSelectionRow {
  return {
    selectionId: Number(r.SelectionID),
    periodMonth: dateOnly(r.PeriodMonth) ?? '',
    factoryId: Number(r.FactoryID),
    factoryCode: r.FactoryCode,
    factoryName: r.FactoryName,
    versionDate: dateOnly(r.VersionDate),
    effectiveDate: dateOnly(r.EffectiveDate) ?? '',
    reason: r.Reason,
    selectedByUsername: r.SelectedByUsername,
    selectedByName: r.SelectedByName,
    selectedAt: instant(r.SelectedAt),
  };
}

@Injectable()
export class SqlForecastVersionRepository implements ForecastVersionRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async listVersions(filter: ForecastVersionFilter) {
    const params: ProcParams = {
      PeriodMonth: { type: sql.Date, value: filter.periodMonth ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      SortColumn: { type: sql.NVarChar(20), value: filter.sort },
      SortDesc: { type: sql.Bit, value: filter.order === 'desc' },
      Offset: { type: sql.Int, value: filter.offset },
      Limit: { type: sql.Int, value: filter.limit },
    };
    const [head, rows] = await this.procedures.queryMulti('usp_Forecast_ListVersions', params);
    return {
      items: ((rows ?? []) as unknown as VersionSqlRow[]).map(toVersionRow),
      totalItems: Number((head?.[0] as { TotalItems?: number } | undefined)?.TotalItems ?? 0),
    };
  }

  async listSelections(filter: { periodMonth?: string; factoryId?: number }): Promise<ForecastSelectionRow[]> {
    const rows = await this.procedures.query<SelectionSqlRow>('usp_Forecast_ListSelections', {
      PeriodMonth: { type: sql.Date, value: filter.periodMonth ?? null },
      FactoryID: { type: sql.Int, value: filter.factoryId ?? null },
    });
    return rows.map(toSelectionRow);
  }

  async latestSnapshotDate(): Promise<string | null> {
    const rows = await this.procedures.query<{ SnapshotDate: Date | string }>('usp_Position_ListSnapshotDates');
    return dateOnly(rows[0]?.SnapshotDate);
  }

  async previewReplace(periodMonth: string, versionDate: string) {
    const rows = await this.procedures.query<{ FactoryID: number; FactoryCode: string; ExistingRows: number | string }>('usp_Forecast_PreviewReplace', {
      PeriodMonth: { type: sql.Date, value: periodMonth },
      VersionDate: { type: sql.Date, value: versionDate },
    });
    return rows.map((r) => ({ factoryId: Number(r.FactoryID), factoryCode: r.FactoryCode, existingRows: Number(r.ExistingRows) }));
  }

  async selectFinal(selection: NewForecastSelection, actor: AuditActor): Promise<number> {
    const rows = await this.procedures.query<{ SelectionID: number | string }>('usp_Forecast_SelectFinal', {
      PeriodMonth: { type: sql.Date, value: selection.periodMonth },
      FactoryID: { type: sql.Int, value: selection.factoryId },
      VersionDate: { type: sql.Date, value: selection.versionDate },
      EffectiveDate: { type: sql.Date, value: selection.effectiveDate },
      Reason: { type: sql.NVarChar(200), value: selection.reason },
      ActorUserID: { type: sql.Int, value: actor.userId },
      ActorUsername: { type: sql.NVarChar(50), value: actor.username.slice(0, 50) },
      IpAddress: { type: sql.NVarChar(45), value: actor.ipAddress?.slice(0, 45) ?? null },
    });
    return Number(rows[0]?.SelectionID);
  }
}
