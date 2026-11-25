// Lớp 3: đọc usp_DataFreshness_Get (GV-03). Không so ngày, không tính (Service và domain làm).
import { Inject, Injectable } from '@nestjs/common';
import { ProcedureService } from '../../../database/procedure.service.js';
import { FRESHNESS_IMPORT_TYPES, type DataFreshnessRepository, type FreshnessFacts, type FreshnessImportType } from '../ports.js';

interface FreshnessRow {
  LatestSnapshotDate: Date | string | null;
  StaleDataDays: number | string;
}

/** Ngày SQL (DATE) → 'YYYY-MM-DD'. Driver mssql trả Date ở UTC nửa đêm, hoặc chuỗi tùy cấu hình. */
function dateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10);
}

interface LatestImportRow {
  BatchType: string;
  LatestSnapshotDate: Date | string | null;
  LastImportedAt: Date | string | null;
}

/** Thời điểm SQL (DATETIME2, UTC) → ISO 8601. */
function instant(value: Date | string | null): string | null {
  if (value === null) return null;
  return typeof value === 'string' ? value : value.toISOString();
}

@Injectable()
export class SqlDataFreshnessRepository implements DataFreshnessRepository {
  constructor(@Inject(ProcedureService) private readonly procedures: ProcedureService) {}

  async load(): Promise<FreshnessFacts> {
    const [row] = await this.procedures.query<FreshnessRow>('usp_DataFreshness_Get');
    // Lần nạp theo loại file dùng lại usp_Import_GetLatest (đã có, chỉ đọc): B6 không cần SP mới.
    const latest = await this.procedures.query<LatestImportRow>('usp_Import_GetLatest');
    const imports = latest
      .filter((r) => (FRESHNESS_IMPORT_TYPES as readonly string[]).includes(r.BatchType))
      .map((r) => ({ batchType: r.BatchType as FreshnessImportType, latestSnapshotDate: dateOnly(r.LatestSnapshotDate), lastImportedAt: instant(r.LastImportedAt) }));
    return { imports, latestSnapshotDate: dateOnly(row?.LatestSnapshotDate ?? null), staleDataDays: Number(row?.StaleDataDays) };
  }
}
