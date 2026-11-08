// Phân tích file Forecast (tên file → version và tuần, tháng nhu cầu; đọc ma trận; tra mã), dùng chung cho xem trước và ghi
// (F03b, US-SUP-03, BR-14, BR-15b). Chép logic từ PremixTrack-FE ForecastAnalyzer. KHÔNG ghi gì.
import { Inject, Injectable } from '@nestjs/common';
import { forecastPeriodMonth, forecastVersionFromFileName, resolveForecastRows, type ForecastRecord } from '../domain/forecast.js';
import type { RowIssue } from '../domain/rowIssue.js';
import { IMPORT_FILE_READER, IMPORT_LOOKUP_REPOSITORY, type ImportFileReader, type ImportLookupRepository } from '../ports.js';
import type { ImportAnalysis } from './import-analysis.js';

export interface ForecastAnalysis extends ImportAnalysis {
  /** Ngày 1 của tháng nhu cầu; null khi tên file sai hoặc tháng người nạp gửi sai. */
  periodMonth: string | null;
  week: number | null;
  records: ForecastRecord[];
  /** Nhà máy có dòng trong file (theo mã đã tra Master), sắp theo mã. */
  factories: { factoryId: number; factoryCode: string }[];
}

@Injectable()
export class ForecastAnalyzer {
  constructor(
    @Inject(IMPORT_FILE_READER) private readonly reader: ImportFileReader,
    @Inject(IMPORT_LOOKUP_REPOSITORY) private readonly lookup: ImportLookupRepository,
  ) {}

  /** @param periodMonthInput tháng người nạp chọn `YYYY-MM`; null = tháng chứa ngày lập (Q-007 của FE, BR-15b). */
  async analyze(fileName: string, content: Uint8Array, periodMonthInput: string | null): Promise<ForecastAnalysis> {
    const errors: RowIssue[] = [];
    const version = forecastVersionFromFileName(fileName);
    if (!version) {
      errors.push({ sheet: '(tên file)', message: 'Tên file phải có dạng "Week NN YYYY … RM usages DDMMYYYY" để biết tuần và ngày lập' });
    }
    const periodMonth = version ? forecastPeriodMonth(version.versionDate, periodMonthInput) : null;
    if (version && periodMonth === null) {
      errors.push({ sheet: '(tháng nhu cầu)', message: `Tháng "${periodMonthInput}" không hợp lệ, dạng YYYY-MM` });
    }

    const file = this.reader.readForecast(content);
    errors.push(...file.issues);
    const reference = (await this.lookup.loadReference()).data;
    const resolved = resolveForecastRows(file.rows, reference);
    errors.push(...resolved.errors);
    const codeById = new Map([...reference.factoryIdByCode].map(([code, id]) => [id, code]));
    const factories = [...new Set(resolved.records.map((r) => r.factoryId))]
      .map((factoryId) => ({ factoryId, factoryCode: codeById.get(factoryId) ?? String(factoryId) }))
      .sort((a, b) => a.factoryCode.localeCompare(b.factoryCode));

    return {
      batchType: 'FORECAST',
      fileName,
      checksum: file.checksum,
      // Ngày của lần nạp Forecast = ngày lập (version)
      snapshotDate: version?.versionDate ?? null,
      cutoffDate: null,
      periodMonth,
      week: version?.week ?? null,
      totalRows: file.totalRows,
      validRows: errors.length === 0 ? resolved.records.length : 0,
      skippedRows: 0,
      errors,
      warnings: resolved.warnings,
      records: resolved.records,
      factories,
    };
  }
}
