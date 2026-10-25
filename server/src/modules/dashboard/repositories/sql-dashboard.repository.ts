// Lớp 3: đọc usp_Import_GetLatest (GV-03). Không quy tắc nghiệp vụ: chỉ đổi dòng SQL sang kiểu của cổng.
import { Inject, Injectable } from '@nestjs/common';
import { ProcedureService } from '../../../database/procedure.service.js';
import { LATEST_IMPORT_TYPES, type DashboardRepository, type LatestImportFact, type LatestImportType } from '../ports.js';

interface LatestRow {
  BatchType: string;
  LatestSnapshotDate: Date | string | null;
  LastImportedAt: Date | string | null;
}

/** Ngày SQL (DATE) → 'YYYY-MM-DD'. Driver mssql trả Date ở UTC nửa đêm, hoặc chuỗi tùy cấu hình. */
function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

/** Thời điểm SQL (DATETIME2, UTC) → ISO 8601. */
function instant(value: Date | string | null): string | null {
  if (value === null) return null;
  return typeof value === 'string' ? value : value.toISOString();
}

@Injectable()
export class SqlDashboardRepository implements DashboardRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async latestImports(): Promise<LatestImportFact[]> {
    const rows = await this.procedures.query<LatestRow>('usp_Import_GetLatest');
    return rows
      .filter((r) => (LATEST_IMPORT_TYPES as readonly string[]).includes(r.BatchType))
      .map((r) => ({
        batchType: r.BatchType as LatestImportType,
        latestSnapshotDate: dateOnly(r.LatestSnapshotDate),
        lastImportedAt: instant(r.LastImportedAt),
      }));
  }
}
