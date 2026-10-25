// Lớp 3: đọc usp_DataFreshness_Get (GV-03). Không so ngày, không tính (Service và domain làm).
import { Inject, Injectable } from '@nestjs/common';
import { ProcedureService } from '../../../database/procedure.service.js';
import type { DataFreshnessRepository, FreshnessFacts } from '../ports.js';

interface FreshnessRow {
  LatestSnapshotDate: Date | string | null;
  StaleDataDays: number | string;
}

/** Ngày SQL (DATE) → 'YYYY-MM-DD'. Driver mssql trả Date ở UTC nửa đêm, hoặc chuỗi tùy cấu hình. */
function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

@Injectable()
export class SqlDataFreshnessRepository implements DataFreshnessRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(): Promise<FreshnessFacts> {
    const [row] = await this.procedures.query<FreshnessRow>('usp_DataFreshness_Get');
    return { latestSnapshotDate: dateOnly(row?.LatestSnapshotDate ?? null), staleDataDays: Number(row?.StaleDataDays) };
  }
}
