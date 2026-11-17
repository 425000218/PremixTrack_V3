// Use case B2: nạp bộ 5 file từ thư mục ngày `<ddmmyy>` ở máy chủ, đi vào ĐÚNG luồng nạp hiện có (US-SUP-04, AC-SUP-04.16 → .22).
// Chỉ đọc; không có đường ghi tắt: xem trước qua PreviewDailySetService, ghi qua ImportDailySetService (như B3 và file tải lên).
import { Inject, Injectable } from '@nestjs/common';
import { AppClock } from '../../../common/time/app-clock.js';
import type { SessionUser } from '../../auth/ports.js';
import { DAILY_SET_TYPES, type DailySetType } from '../domain/dailySet.js';
import { validateErpDate } from '../domain/erpExports.js';
import { DAILY_FOLDER, type DailyFolderIgnored, type DailyFolderPort } from '../ports.js';
import { assertSameAsPreview } from './daily-set-source.js';
import { ImportDailySetService, type ImportDailySetResult } from './import-daily-set.service.js';
import { requireAllFactoriesScope } from './master-data-analysis.js';
import { PreviewDailySetService, type DailySetPreview } from './preview-daily-set.service.js';

export interface FolderFileView {
  type: DailySetType;
  fileName: string;
  size: number;
  sha256: string;
}

export interface FolderDailySetPreview extends DailySetPreview {
  folder: { date: string; files: FolderFileView[]; ignored: DailyFolderIgnored[] };
}

@Injectable()
export class FolderDailySetService {
  constructor(
    @Inject(DAILY_FOLDER) private readonly folder: DailyFolderPort,
    @Inject(AppClock) private readonly clock: AppClock,
    @Inject(PreviewDailySetService) private readonly previewer: PreviewDailySetService,
    @Inject(ImportDailySetService) private readonly importer: ImportDailySetService,
  ) {}

  async dates(user: SessionUser): Promise<{ date: string; folder: string; fileCount: number }[]> {
    requireAllFactoriesScope(user, 'bộ file ngày chốt'); // 403 trước mọi lần đọc đĩa
    return this.folder.listDates();
  }

  async preview(input: { user: SessionUser; date: unknown }): Promise<FolderDailySetPreview> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt');
    const got = await this.read(input.date);
    const preview = await this.previewer.execute({ user: input.user, files: got.files.map((f) => ({ fileName: f.fileName, content: f.content })) });
    return { ...preview, folder: { date: got.date, files: got.files.map(({ type, fileName, size, sha256 }) => ({ type, fileName, size, sha256 })), ignored: got.ignored } };
  }

  async import(input: { user: SessionUser; ipAddress: string | null; date: unknown; confirmBackfill: boolean; checksums: unknown }): Promise<ImportDailySetResult> {
    requireAllFactoriesScope(input.user, 'bộ file ngày chốt');
    const got = await this.read(input.date);
    assertSameAsPreview(input.checksums, new Map(got.files.map((f) => [f.type, f.sha256])), DAILY_SET_TYPES, 'thư mục');
    return this.importer.execute({
      user: input.user,
      ipAddress: input.ipAddress,
      files: got.files.map((f) => ({ fileName: f.fileName, content: f.content })),
      confirmBackfill: input.confirmBackfill,
      source: 'FOLDER',
    });
  }

  private async read(rawDate: unknown) {
    const date = validateErpDate(rawDate, this.clock.today());
    const content = await this.folder.read(date);
    return { date, ...content };
  }
}
