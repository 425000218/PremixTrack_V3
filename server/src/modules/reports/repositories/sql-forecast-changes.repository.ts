// Lớp 3: R4 Biến động dự báo gọi usp_Report_ForecastVersions và usp_Report_ForecastChanges (GV-03) qua `query`, tham số khai kiểu.
// Không tính gì, không kiểm phạm vi (Service làm); chỉ đổi cột SQL sang trường của domain.
import { Inject, Injectable } from '@nestjs/common';
import sql from 'mssql';
import { ProcedureService, type ProcParams } from '../../../database/procedure.service.js';
import type { ForecastLine, ForecastVersion } from '../domain/forecastChanges.js';
import type { ForecastChangesFilter, ForecastChangesRepository } from '../forecast-changes.ports.js';
import { dateOnly } from './sql-inbound-schedule.repository.js';

type Raw = Record<string, unknown>;

export function toForecastLine(r: Raw): ForecastLine {
  return {
    versionDate: dateOnly(r.VersionDate) ?? '',
    periodMonth: dateOnly(r.PeriodMonth) ?? '',
    factoryId: Number(r.FactoryID),
    factoryCode: String(r.FactoryCode),
    factoryName: r.FactoryName === null || r.FactoryName === undefined ? null : String(r.FactoryName),
    materialId: Number(r.MaterialID),
    materialCode: String(r.MaterialCode),
    materialName: String(r.MaterialName),
    materialGroup: String(r.MaterialGroup),
    category: String(r.Category),
    forecastQtyKg: Number(r.ForecastQtyKg),
  };
}

/** Tháng dự báo của lần nạp: "2026-11-01" → "2026-11". */
export function toForecastVersion(r: Raw): ForecastVersion {
  return { versionDate: dateOnly(r.VersionDate) ?? '', periodMonth: (dateOnly(r.PeriodMonth) ?? '').slice(0, 7) };
}

@Injectable()
export class SqlForecastChangesRepository implements ForecastChangesRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async versions(onlyUserId: number | null): Promise<ForecastVersion[]> {
    const rows = await this.procedures.query<Raw>('usp_Report_ForecastVersions', { OnlyUserID: { type: sql.Int, value: onlyUserId } });
    return rows.map(toForecastVersion);
  }

  async load(filter: ForecastChangesFilter): Promise<ForecastLine[]> {
    const params: ProcParams = {
      VersionDates: { type: sql.NVarChar(sql.MAX), value: filter.versionDates.join(',') },
      FactoryID: { type: sql.Int, value: filter.factoryId },
      MaterialGroup: { type: sql.NVarChar(20), value: filter.materialGroup ?? null },
      Category: { type: sql.NVarChar(50), value: filter.category ?? null },
      MaterialID: { type: sql.Int, value: filter.materialId ?? null },
      Search: { type: sql.NVarChar(100), value: filter.search ?? null },
      OnlyUserID: { type: sql.Int, value: filter.onlyUserId },
    };
    const rows = await this.procedures.query<Raw>('usp_Report_ForecastChanges', params);
    return rows.map(toForecastLine);
  }
}
