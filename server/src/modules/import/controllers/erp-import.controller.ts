// Lớp 1: /api/v1/imports/erp — lấy bộ 5 file ngày chốt từ ERP giả lập MOCK_SV (B3, US-SUP-04, AC-SUP-04.8 → .15).
// Chỉ nhận ngày, gọi service, trả gói phản hồi. Không SQL, không URL từ client. Quyền import.run ở Guard; phạm vi ALL kiểm ở service.
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { ErpImportBody, ErpPreviewBody, ErpStatusView } from '../dto/erp-import.dto.js';
import { ImportDailySetResultView } from '../dto/import-f03b.dto.js';
import { ErpDailySetService, type ErpDailySetPreview, type ErpStatus } from '../services/erp-daily-set.service.js';
import type { ImportDailySetResult } from '../services/import-daily-set.service.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.run, hoặc vai trò không có phạm vi tất cả nhà máy', 'FORBIDDEN')
@ApiError(502, 'ERP từ chối khóa, trả lỗi, chuyển hướng hoặc trả file hỏng (thông báo chung, không kèm thân phản hồi của ERP)', 'BAD_GATEWAY')
@ApiError(503, 'Chưa cấu hình kết nối ERP trong .env', 'SERVICE_UNAVAILABLE')
@ApiError(504, 'ERP không trả lời kịp (mặc định 15 giây)', 'GATEWAY_TIMEOUT')
@Controller('imports/erp')
export class ErpImportController {
  constructor(@Inject(ErpDailySetService) private readonly erp: ErpDailySetService) {}

  @Get('status')
  @RequirePermission('import.run')
  @ApiOperation({ summary: 'Đã cấu hình kết nối ERP chưa, ERP có đang chạy không', description: 'Chỉ trả host:cổng; không lộ khóa API hay đường dẫn đầy đủ.' })
  @ApiEnvelope(200, 'Trạng thái kết nối ERP', ErpStatusView)
  async status(@CurrentUser() user: SessionUser): Promise<ErpStatus> {
    return this.erp.status(user);
  }

  @Post('daily-set/preview')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('import.run')
  @ApiOperation({
    summary: 'Lấy bộ 5 file của một ngày xuất từ ERP và xem trước (không ghi)',
    description:
      'Server gọi địa chỉ ERP cố định trong .env, tải từng file (≤ 20 MB, timeout 15 giây, không theo redirect, đối chiếu SHA-256) rồi đưa vào CÙNG bộ kiểm với xem trước bộ 5 file tải lên. Thân phản hồi như POST /imports/daily-set/preview kèm `erp.files`.',
  })
  @ApiError(400, 'Ngày sai dạng, ở tương lai, hoặc ERP không có dữ liệu ngày đó', 'VALIDATION_ERROR')
  @ApiError(413, 'Một file từ ERP lớn hơn 20 MB', 'PAYLOAD_TOO_LARGE')
  async previewSet(@CurrentUser() user: SessionUser, @Body() body: ErpPreviewBody): Promise<ErpDailySetPreview> {
    return this.erp.preview({ user, date: body.date, sourceId: body.sourceId });
  }

  @Post('daily-set')
  @RequirePermission('import.run')
  @ApiOperation({
    summary: 'Lấy bộ 5 file từ ERP và ghi (cùng luồng nạp bộ 5 file)',
    description:
      'Tải lại bộ file, so SHA-256 với `checksums` của bản xem trước (lệch → 409), rồi đi qua đúng ImportDailySetService: một transaction, lưu file gốc, kiểm chéo BR-15d, nạp bù cần confirmBackfill = true (BR-38), nhật ký ghi nguồn ERP_API.',
  })
  @ApiEnvelope(201, 'Lần nạp của từng file, số dòng ghi, cảnh báo chất lượng', ImportDailySetResultView)
  @ApiError(400, 'Bộ file sai (thiếu file, lỗi dòng) hoặc ngày, checksums sai dạng', 'VALIDATION_ERROR')
  @ApiError(409, 'Nạp bù thiếu confirmBackfill (BR-38) hoặc dữ liệu ERP đã đổi so với bản xem trước', 'CONFLICT')
  @ApiError(413, 'Một file từ ERP lớn hơn 20 MB', 'PAYLOAD_TOO_LARGE')
  async importSet(@CurrentUser() user: SessionUser, @Body() body: ErpImportBody, @Req() req: Request): Promise<ApiResult<ImportDailySetResult>> {
    const result = await this.erp.import({ user, ipAddress: clientIp(req), date: body.date, sourceId: body.sourceId, confirmBackfill: body.confirmBackfill === true, checksums: body.checksums });
    return ok(result, `Đã nạp bộ 5 file ngày chốt ${result.snapshotDate} từ ERP`);
  }
}
