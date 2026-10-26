// Lớp 1: /api/v1/config — cấu hình chung và ngưỡng theo cặp (F02b, đặc tả 5.2). Chỉ nhận request, gọi service, trả gói phản hồi.
// Không SQL, không quy tắc nghiệp vụ. GET: mọi người đã đăng nhập (A5). Ghi: system-config.edit (ADMIN); threshold.edit (ADMIN, PLANNER).
import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, ParseIntPipe, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { ListThresholdsQueryDto, SystemConfigView, ThresholdView, UpdateSystemConfigDto, UpsertThresholdDto, UpsertThresholdResultView } from '../dto/config.dto.js';
import type { SystemConfigRecord, ThresholdRecord } from '../ports.js';
import { DeleteThresholdService } from '../services/delete-threshold.service.js';
import { GetSystemConfigService } from '../services/get-system-config.service.js';
import { ListThresholdsService } from '../services/list-thresholds.service.js';
import { UpdateSystemConfigService } from '../services/update-system-config.service.js';
import { UpsertThresholdService, type UpsertThresholdResult } from '../services/upsert-threshold.service.js';

@ApiTags('Cấu hình')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('config')
export class ConfigController {
  constructor(
    @Inject(GetSystemConfigService) private readonly getConfig: GetSystemConfigService,
    @Inject(UpdateSystemConfigService) private readonly updateConfig: UpdateSystemConfigService,
    @Inject(ListThresholdsService) private readonly listThresholds: ListThresholdsService,
    @Inject(UpsertThresholdService) private readonly upsertThreshold: UpsertThresholdService,
    @Inject(DeleteThresholdService) private readonly deleteThreshold: DeleteThresholdService,
  ) {}

  @Get('system')
  @ApiOperation({ summary: 'Xem cấu hình chung', description: 'Mọi người đã đăng nhập (A5). 17 tham số của cfg_System kèm người sửa và thời điểm sửa gần nhất.' })
  @ApiEnvelope(200, 'Cấu hình chung hiện tại', SystemConfigView)
  async system(): Promise<ApiResult<SystemConfigRecord>> {
    return ok(await this.getConfig.execute());
  }

  @Put('system')
  @RequirePermission('system-config.edit')
  @ApiOperation({
    summary: 'Sửa cấu hình chung',
    description:
      'Quyền system-config.edit (chỉ ADMIN). Gửi đủ 17 tham số. BR-12: Critical < Warning < Overstock ≤ OverstockLowUsage, sai → 400, không đổi. ' +
      'BR-12b: nếu cấu hình mới làm ngưỡng ghi đè của cặp nào sai thứ tự thì 409 kèm danh sách cặp (details), không lưu. Hợp lệ thì ghi người sửa, thời điểm và nhật ký cũ/mới; mức của vị thế đổi theo ngay.',
  })
  @ApiEnvelope(200, 'Cấu hình sau khi lưu', SystemConfigView)
  @ApiError(400, 'Thiếu hoặc sai tham số, hoặc sai thứ tự ngưỡng (BR-12)', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền system-config.edit', 'FORBIDDEN')
  @ApiError(409, 'Làm ngưỡng ghi đè của một số cặp sai thứ tự (BR-12b); details liệt kê các cặp', 'CONFLICT')
  async updateSystem(@CurrentUser() user: SessionUser, @Body() body: UpdateSystemConfigDto, @Req() req: Request): Promise<ApiResult<SystemConfigRecord>> {
    const saved = await this.updateConfig.execute({ user, ipAddress: clientIp(req), body: { ...body } });
    return ok(saved, 'Đã lưu cấu hình chung');
  }

  @Get('thresholds')
  @ApiOperation({
    summary: 'Danh sách ngưỡng ghi đè theo cặp',
    description:
      'Mọi người đã đăng nhập (A5). Phạm vi ASSIGNED chỉ thấy nhà máy được gán; factoryId ngoài phạm vi → 403. Phân trang (all / 50 / 20 / 10), sắp xếp, lọc nhà máy, nguyên liệu; tìm mã NM, mã NL, tên NL, ghi chú. Trả giá trị ghi đè thô, không tính mức.',
  })
  @ApiListEnvelope(200, 'Ngưỡng của trang + meta phân trang', ThresholdView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async thresholds(@CurrentUser() user: SessionUser, @Query() query: ListThresholdsQueryDto): Promise<ApiResult<ThresholdRecord[]>> {
    const { items, meta } = await this.listThresholds.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      factoryId: query.factoryId,
      materialId: query.materialId,
    });
    return paginated(items, meta);
  }

  @Put('thresholds/:factoryId/:materialId')
  @RequirePermission('threshold.edit')
  @ApiOperation({
    summary: 'Ghi đè ngưỡng của một cặp',
    description:
      'Quyền threshold.edit (ADMIN, PLANNER); nhà máy phải trong phạm vi (G5). Số hoặc null = dùng mặc định; cần ít nhất một giá trị. ' +
      'BR-12a: Critical chung < Warning hiệu lực < Overstock hiệu lực; SafetyDays 0–365; DeliveryDays 1–365; DeliveryQtyKg số kg nguyên > 0 → sai thì 400, không ghi. ' +
      'BR-12c: DeliveryQtyKg lớn hơn nhu cầu tháng hiệu lực thì vẫn lưu và trả kèm warnings (cảnh báo mềm).',
  })
  @ApiEnvelope(200, 'Giá trị đã lưu kèm cảnh báo mềm (nếu có)', UpsertThresholdResultView)
  @ApiError(400, 'Giá trị vi phạm BR-12a hoặc dải cho phép', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền threshold.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Cặp nhà máy – nguyên liệu không có trong danh mục', 'NOT_FOUND')
  async upsert(
    @CurrentUser() user: SessionUser,
    @Param('factoryId', ParseIntPipe) factoryId: number,
    @Param('materialId', ParseIntPipe) materialId: number,
    @Body() body: UpsertThresholdDto,
    @Req() req: Request,
  ): Promise<ApiResult<UpsertThresholdResult>> {
    const result = await this.upsertThreshold.execute({ user, ipAddress: clientIp(req), factoryId, materialId, body: { ...body } });
    return ok(result, result.warnings.length > 0 ? 'Đã lưu ngưỡng (có cảnh báo)' : 'Đã lưu ngưỡng');
  }

  @Delete('thresholds/:factoryId/:materialId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequirePermission('threshold.edit')
  @ApiOperation({
    summary: 'Xóa ngưỡng ghi đè của một cặp',
    description: 'Quyền threshold.edit (ADMIN, PLANNER); nhà máy trong phạm vi. Xóa thì cặp về mặc định cfg_System (AC-SUP-09.1); cặp vẫn được theo dõi.',
  })
  @ApiResponse({ status: 204, description: 'Đã xóa, không có nội dung' })
  @ApiError(403, 'Thiếu quyền threshold.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Cặp này chưa có ngưỡng ghi đè', 'NOT_FOUND')
  async remove(
    @CurrentUser() user: SessionUser,
    @Param('factoryId', ParseIntPipe) factoryId: number,
    @Param('materialId', ParseIntPipe) materialId: number,
    @Req() req: Request,
  ): Promise<void> {
    await this.deleteThreshold.execute({ user, ipAddress: clientIp(req), factoryId, materialId });
  }
}
