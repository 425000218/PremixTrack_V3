// Use case B3: lấy bộ 5 file ngày chốt từ ERP giả lập rồi đưa vào ĐÚNG luồng nạp hiện có (US-SUP-04, AC-SUP-04.8 → .14).
// Không có đường ghi tắt: sau khi tải, file đi qua PreviewDailySetService (xem trước) hoặc ImportDailySetService (ghi), như file người dùng tải lên.
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import { BadGatewayError, ConflictError, ServiceUnavailableError } from '../../../common/errors.js';
import type { SessionUser } from '../../auth/ports.js';
import { checkErpListing, diffChecksums, ERP_TYPE_TO_DAILY_SET, validateErpDate, type ErpExportEntry, type ErpType } from '../domain/erpExports.js';
import { ERP_EXPORT_CLIENT, type ErpExportPort } from '../ports.js';
import type { UploadedXlsx } from './daily-set-analyzer.js';
import { ImportDailySetService, type ImportDailySetResult } from './import-daily-set.service.js';
import { requireAllFactoriesScope } from './master-data-analysis.js';
import { PreviewDailySetService, type DailySetPreview } from './preview-daily-set.service.js';

export interface ErpStatus {
  configured: boolean;
  /** null khi chưa cấu hình (không gọi ra ngoài). */
  reachable: boolean | null;
  /** host:cổng, không lộ đường dẫn hay khóa. */
  host: string | null;
}

export interface ErpFileView {
  type: ErpType;
  fileName: string;
  size: number;
  sha256: string;
}

export interface ErpDailySetPreview extends DailySetPreview {
  erp: { date: string; files: ErpFileView[] };
}

interface Fetched {
  date: string;
  files: UploadedXlsx[];
  entries: Map<ErpType, ErpExportEntry>;
}

@Injectable()
export class ErpDailySetService {
  constructor(
    @Inject(ERP_EXPORT_CLIENT) private readonly erp: ErpExportPort,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(PreviewDailySetService) private readonly previewer: PreviewDailySetService,
    @Inject(ImportDailySetService) private readonly importer: ImportDailySetService,
  ) {}

  async status(user: SessionUser): Promise<ErpStatus> {
    requireAllFactoriesScope(user, 'bộ file ngày chốt');
    if (!this.erp.isConfigured()) return { configured: false, reachable: null, host: null };
    return { configured: true, reachable: await this.erp.health(), host: this.erp.hostLabel() };
  }

  async preview(input: { user: SessionUser; date: unknown }): Promise<ErpDailySetPreview> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt'); // 403 trước mọi lời gọi ra ngoài
    const got = await this.fetchSet(input.date);
    const preview = await this.previewer.execute({ user: input.user, files: got.files });
    return { ...preview, erp: { date: got.date, files: [...got.entries.values()].map(({ type, fileName, size, sha256 }) => ({ type, fileName, size, sha256 })) } };
  }

  async import(input: { user: SessionUser; ipAddress: string | null; date: unknown; confirmBackfill: boolean; checksums: unknown }): Promise<ImportDailySetResult> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt');
    const got = await this.fetchSet(input.date);
    // Q-094: bộ file vừa tải phải đúng bộ đã xem trước, nếu không người dùng ghi thứ họ chưa xem.
    const sha = new Map<ErpType, string>([...got.entries].map(([type, e]) => [type, e.sha256]));
    const changed = diffChecksums(input.checksums, sha);
    if (changed.length > 0) throw new ConflictError(`Dữ liệu ERP đã đổi so với bản xem trước (${changed.join(', ')}). Xem trước lại rồi ghi.`);
    return this.importer.execute({ user: input.user, ipAddress: input.ipAddress, files: got.files, confirmBackfill: input.confirmBackfill, source: 'ERP_API' });
  }

  /** Liệt kê rồi tải từng file có mặt (loại thiếu để bộ phân tích báo BR-17, AC-SUP-04.13). */
  private async fetchSet(rawDate: unknown): Promise<Fetched> {
    const date = validateErpDate(rawDate, this.clock.today());
    if (!this.erp.isConfigured()) {
      throw new ServiceUnavailableError('Chưa cấu hình kết nối ERP');
    }
    const { byType, problems } = checkErpListing(await this.erp.list(date));
    if (problems.length > 0) throw new BadGatewayError(`ERP trả danh sách file không hợp lệ: ${problems.join('; ')}`);
    const files: UploadedXlsx[] = [];
    for (const type of Object.keys(ERP_TYPE_TO_DAILY_SET)) {
      const entry = byType.get(type);
      if (!entry) continue;
      files.push({ fileName: entry.fileName, content: await this.erp.download(date, type, entry) });
    }
    return { date, files, entries: byType };
  }
}
