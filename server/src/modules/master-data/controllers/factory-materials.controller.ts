// Lớp 1: /api/v1/factory-materials — cặp nhà máy – nguyên liệu (DM-09, BR-31).
// GET: mọi người đã đăng nhập (A5); dữ liệu lọc theo phạm vi nhà máy, factoryId ngoài phạm vi → 403 (đặc tả 3.4).
// PUT /factory-materials/:factoryId/:materialId/tracking: bật/tắt theo dõi (F02b, quyền factory-material.edit, BR-52).
import { Body, Controller, Get, Inject, Param, ParseIntPipe, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { SetTrackingDto, TrackingView } from '../dto/catalog-write.dto.js';
import { FactoryMaterialView, ListFactoryMaterialsQueryDto } from '../dto/catalog.dto.js';
import type { FactoryMaterial } from '../ports.js';
import { ListFactoryMaterialsService } from '../services/list-factory-materials.service.js';
import { SetFactoryMaterialTrackingService } from '../services/set-factory-material-tracking.service.js';

@ApiTags('Danh mục')
@ApiBearerAuth()
@Controller('factory-materials')
export class FactoryMaterialsController {
  constructor(
    @Inject(ListFactoryMaterialsService) private readonly listPairs: ListFactoryMaterialsService,
    @Inject(SetFactoryMaterialTrackingService) private readonly setTracking: SetFactoryMaterialTrackingService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách cặp nhà máy – nguyên liệu',
    description:
      'Mọi người đã đăng nhập (A5). Vai trò phạm vi ASSIGNED chỉ thấy cặp của nhà máy được gán; factoryId ngoài phạm vi → 403. ' +
      'Phân trang, sắp xếp; lọc nhà máy, Category, Nhóm, đang theo dõi, trạng thái; tìm mã NM, mã, tên NL.',
  })
  @ApiListEnvelope(200, 'Cặp của trang + meta phân trang', FactoryMaterialView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  @ApiError(403, 'Nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListFactoryMaterialsQueryDto): Promise<ApiResult<FactoryMaterial[]>> {
    const { items, meta } = await this.listPairs.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      factoryId: query.factoryId,
      category: query.category || undefined,
      materialGroup: query.materialGroup,
      isTracked: query.isTracked,
      isActive: query.isActive,
    });
    return paginated(items, meta);
  }

  @Put(':factoryId/:materialId/tracking')
  @RequirePermission('factory-material.edit')
  @ApiOperation({
    summary: 'Bật/tắt theo dõi cặp nhà máy – nguyên liệu',
    description:
      'Quyền factory-material.edit (PLANNER; ADMIN không có → 403); cặp phải thuộc nhà máy trong phạm vi (G5). Tắt theo dõi thì cặp ẩn khỏi vị thế và đề xuất giao, dữ liệu đã nạp vẫn giữ (AC-SUP-02.1). ' +
      'BR-52: tắt cặp còn PO Pending (tổng còn lại ở ngày chốt mới nhất > 0) mà thiếu confirmDeactivate = true → 409, không ghi gì; gửi lại kèm confirmDeactivate = true để xác nhận (AC-SUP-02.2). Ghi nhật ký cũ/mới kèm việc xác nhận (BR-53).',
  })
  @ApiEnvelope(200, 'Trạng thái theo dõi sau khi đổi', TrackingView)
  @ApiError(400, 'Dữ liệu sai (isTracked không phải true/false)', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  @ApiError(403, 'Thiếu quyền factory-material.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Cặp nhà máy – nguyên liệu không có trong danh mục', 'NOT_FOUND')
  @ApiError(409, 'Cặp còn PO Pending, cần confirmDeactivate = true (BR-52)', 'CONFLICT')
  async track(
    @CurrentUser() user: SessionUser,
    @Param('factoryId', ParseIntPipe) factoryId: number,
    @Param('materialId', ParseIntPipe) materialId: number,
    @Body() body: SetTrackingDto,
    @Req() req: Request,
  ): Promise<ApiResult<TrackingView>> {
    const result = await this.setTracking.execute({
      user,
      ipAddress: clientIp(req),
      factoryId,
      materialId,
      isTracked: body.isTracked,
      confirmDeactivate: body.confirmDeactivate,
    });
    return ok(result, result.isTracked ? 'Đã bật theo dõi' : 'Đã tắt theo dõi');
  }
}
