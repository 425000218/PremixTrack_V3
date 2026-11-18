// Use case B3: lấy bộ 5 file ngày chốt từ ERP giả lập rồi đưa vào ĐÚNG luồng nạp hiện có (US-SUP-04, AC-SUP-04.8 → .14).
// Không có đường ghi tắt: sau khi tải, file đi qua PreviewDailySetService (xem trước) hoặc ImportDailySetService (ghi), như file người dùng tải lên.
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import { FailedDependencyError, ValidationError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { checkErpListing, ERP_CONNECTION_PERMISSION, ERP_TYPES, ERP_TYPE_TO_DAILY_SET, validateErpDate, type ErpCallRecord, type ErpConnection, type ErpExportEntry, type ErpType } from '../domain/erpExports.js';
import { ERP_EXPORT_CLIENT, type ErpExportPort, type ErpSourcesPort } from '../ports.js';
import type { UploadedXlsx } from './daily-set-analyzer.js';
import { assertSameAsPreview } from './daily-set-source.js';
import { ImportDailySetService, type ImportDailySetResult } from './import-daily-set.service.js';
import { requireAllFactoriesScope } from './master-data-analysis.js';
import { PreviewDailySetService, type DailySetPreview } from './preview-daily-set.service.js';

export interface ErpSourceStatus {
  id: string;
  label: string;
  /** host:cổng, không lộ đường dẫn hay khóa (URL đầy đủ chỉ ở connection, AC-SUP-04.29). */
  host: string | null;
  reachable: boolean;
}

export interface ErpStatus {
  configured: boolean;
  defaultSourceId: string | null;
  sources: ErpSourceStatus[];
}

export interface ErpFileView {
  type: ErpType;
  fileName: string;
  size: number;
  sha256: string;
}

export interface ErpDailySetPreview extends DailySetPreview {
  erp: { date: string; files: ErpFileView[]; sourceId: string; label: string; host: string | null };
  /** Chỉ có khi người gọi có system-config.edit (AC-SUP-04.27); người khác: KHÔNG có trường này. */
  connection?: ErpConnection;
}

export type ErpImportResult = ImportDailySetResult & { connection?: ErpConnection };

interface Fetched {
  date: string;
  files: UploadedXlsx[];
  entries: Map<ErpType, ErpExportEntry>;
  calls: ErpCallRecord[];
  source: ErpExportPort;
}

@Injectable()
export class ErpDailySetService {
  constructor(
    @Inject(ERP_EXPORT_CLIENT) private readonly sources: ErpSourcesPort,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(PreviewDailySetService) private readonly previewer: PreviewDailySetService,
    @Inject(ImportDailySetService) private readonly importer: ImportDailySetService,
  ) {}

  async status(user: SessionUser): Promise<ErpStatus> {
    requireAllFactoriesScope(user, 'bộ file ngày chốt');
    const all = this.sources.all();
    const sources = await Promise.all(
      all.map(async (src): Promise<ErpSourceStatus> => {
        const d = src.describe();
        return { id: d.id, label: d.label, host: d.host, reachable: await src.health() };
      }),
    );
    return { configured: all.length > 0, defaultSourceId: this.sources.defaultId(), sources };
  }

  async preview(input: { user: SessionUser; date: unknown; sourceId?: unknown }): Promise<ErpDailySetPreview> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt'); // 403 trước mọi lời gọi ra ngoài
    const got = await this.fetchSet(input.date, input.sourceId);
    const preview = await this.previewer.execute({ user: input.user, files: got.files });
    const d = got.source.describe();
    return {
      ...preview,
      erp: { date: got.date, files: [...got.entries.values()].map(({ type, fileName, size, sha256 }) => ({ type, fileName, size, sha256 })), sourceId: d.id, label: d.label, host: d.host },
      ...this.connectionOf(input.user, got),
    };
  }

  async import(input: { user: SessionUser; ipAddress: string | null; date: unknown; sourceId?: unknown; confirmBackfill: boolean; checksums: unknown }): Promise<ErpImportResult> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt');
    const got = await this.fetchSet(input.date, input.sourceId);
    // Q-094: bộ file vừa tải phải đúng bộ đã xem trước, nếu không người dùng ghi thứ họ chưa xem.
    assertSameAsPreview(input.checksums, new Map<ErpType, string>([...got.entries].map(([type, e]) => [type, e.sha256])), ERP_TYPES, 'ERP');
    const result = await this.importer.execute({ user: input.user, ipAddress: input.ipAddress, files: got.files, confirmBackfill: input.confirmBackfill, source: 'ERP_API', sourceId: got.source.describe().id });
    return { ...result, ...this.connectionOf(input.user, got) };
  }

  /** AC-SUP-04.27: chi tiết kết nối CHỈ cho người có system-config.edit, kiểm ở server; không có quyền → không có trường. */
  private connectionOf(user: SessionUser, got: Fetched): { connection?: ErpConnection } {
    if (!user.permissions.includes(ERP_CONNECTION_PERMISSION)) return {};
    const d = got.source.describe();
    return { connection: { sourceId: d.id, label: d.label, baseUrl: d.baseUrl ?? '', zeroTrust: d.zeroTrust, calls: got.calls } };
  }

  /** Liệt kê rồi tải từng file có mặt (loại thiếu để bộ phân tích báo BR-17, AC-SUP-04.13). */
  private async fetchSet(rawDate: unknown, rawSourceId: unknown): Promise<Fetched> {
    const date = validateErpDate(rawDate, this.clock.today());
    const source = this.resolveSource(rawSourceId); // id lạ → 400 TRƯỚC mọi lời gọi ra ngoài (AC-SUP-04.25)
    const calls: ErpCallRecord[] = [];
    const { byType, problems } = checkErpListing(await source.list(date, calls));
    if (problems.length > 0) throw new FailedDependencyError(`ERP trả danh sách file không hợp lệ: ${problems.join('; ')}`, 'ERP_BAD_RESPONSE');
    const files: UploadedXlsx[] = [];
    for (const type of Object.keys(ERP_TYPE_TO_DAILY_SET)) {
      const entry = byType.get(type);
      if (!entry) continue;
      files.push({ fileName: entry.fileName, content: await source.download(date, type, entry, calls) });
    }
    return { date, files, entries: byType, calls, source };
  }

  /** Không có sourceId → nguồn mặc định; sourceId phải thuộc danh sách cấu hình, client không chỉ định được địa chỉ hay khóa. */
  private resolveSource(rawSourceId: unknown): ErpExportPort {
    const defaultId = this.sources.defaultId();
    if (defaultId === null) throw new FailedDependencyError('Chưa cấu hình kết nối ERP', 'ERP_NOT_CONFIGURED');
    const id = rawSourceId === undefined || rawSourceId === null ? defaultId : rawSourceId;
    const found = typeof id === 'string' ? this.sources.find(id) : null;
    if (found === null) throw new ValidationError('Nguồn ERP không hợp lệ', [{ field: 'sourceId', message: 'Nguồn ERP không thuộc danh sách cấu hình' }]);
    return found;
  }
}
