// Lớp 1: /api/v1/imports/folder — nạp bộ 5 file từ thư mục ngày ở máy chủ (B2, US-SUP-04, AC-SUP-04.16 → .23).
// Chỉ nhận ngày, gọi service, trả gói phản hồi. Không SQL, không đường dẫn từ client. Quyền import.run ở Guard; phạm vi ALL kiểm ở service.
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { FolderDateView, FolderImportBody, FolderPreviewBody } from '../dto/folder-import.dto.js';
import { ImportDailySetResultView } from '../dto/import-f03b.dto.js';
import { FolderDailySetService, type FolderDailySetPreview } from '../services/folder-daily-set.service.js';
import type { ImportDailySetResult } from '../services/import-daily-set.service.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.run, hoặc vai trò không có phạm vi tất cả nhà máy', 'FORBIDDEN')
@ApiError(424, 'Không đọc được thư mục nạp trên máy chủ (sửa 18/11/2026: không dùng 5xx vì Cloudflare thay phản hồi 5xx bằng trang HTML; thông báo chung, không lộ đường dẫn)', 'FOLDER_UNAVAILABLE')
@Controller('imports/folder')
export class FolderImportController {
  constructor(@Inject(FolderDailySetService) private readonly folder: FolderDailySetService) {}

  @Get('dates')
  @RequirePermission('import.run')
  @ApiOperation({ summary: 'Các ngày có thư mục trên máy chủ', description: '60 ngày mới nhất có thư mục tên ddmmyy dưới gốc nạp; mỗi ngày kèm số file nhận diện được. Không liệt kê thư mục lưu file gốc.' })
  @ApiListEnvelope(200, 'Danh sách ngày', FolderDateView, false)
  async dates(@CurrentUser() user: SessionUser): Promise<{ date: string; folder: string; fileCount: number }[]> {
    return this.folder.dates(user);
  }

  @Post('daily-set/preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('import.run')
  @ApiOperation({
    summary: 'Đọc thư mục ngày ở máy chủ và xem trước bộ 5 file (không ghi)',
    description:
      'Chỉ đọc file thường .xlsx ≤ 20 MB trong thư mục của ngày; nhận diện loại theo tên; file lạ, symlink, thư mục con được bỏ qua và nêu trong `folder.ignored`. Đưa vào CÙNG bộ kiểm với xem trước bộ 5 file tải lên.',
  })
  @ApiError(400, 'Ngày sai dạng hoặc ở tương lai', 'VALIDATION_ERROR')
  @ApiError(404, 'Chưa có thư mục cho ngày này', 'NOT_FOUND')
  async previewSet(@CurrentUser() user: SessionUser, @Body() body: FolderPreviewBody): Promise<FolderDailySetPreview> {
    return this.folder.preview({ user, date: body.date });
  }

  @Post('daily-set')
  @RequirePermission('import.run')
  @ApiOperation({
    summary: 'Đọc thư mục ngày ở máy chủ và ghi (cùng luồng nạp bộ 5 file)',
    description:
      'Đọc lại thư mục, so SHA-256 với `checksums` của bản xem trước (lệch → 409), rồi đi qua đúng ImportDailySetService: một transaction, lưu file gốc, kiểm chéo BR-15d, nạp bù cần confirmBackfill = true (BR-38), nhật ký ghi nguồn FOLDER. Không xóa hay chuyển file trong thư mục ngày.',
  })
  @ApiEnvelope(201, 'Lần nạp của từng file, số dòng ghi, cảnh báo chất lượng', ImportDailySetResultView)
  @ApiError(400, 'Bộ file sai (thiếu file, lỗi dòng) hoặc ngày, checksums sai dạng', 'VALIDATION_ERROR')
  @ApiError(404, 'Chưa có thư mục cho ngày này', 'NOT_FOUND')
  @ApiError(409, 'Nạp bù thiếu confirmBackfill (BR-38) hoặc thư mục đã đổi so với bản xem trước', 'CONFLICT')
  async importSet(@CurrentUser() user: SessionUser, @Body() body: FolderImportBody, @Req() req: Request): Promise<ApiResult<ImportDailySetResult>> {
    const result = await this.folder.import({ user, ipAddress: clientIp(req), date: body.date, confirmBackfill: body.confirmBackfill === true, checksums: body.checksums });
    return ok(result, `Đã nạp bộ 5 file ngày chốt ${result.snapshotDate} từ thư mục máy chủ`);
  }
}
