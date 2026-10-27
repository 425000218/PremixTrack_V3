// Lớp 1: /api/v1/demand-overrides — nhu cầu tháng sửa tay (F04b, đặc tả 5.4). Chỉ nhận request, gọi service, trả gói phản hồi.
// Không SQL, không quy tắc nghiệp vụ. Quyền position.view (xem) / demand-override.edit (sửa, bỏ) kiểm ở Guard; phạm vi nhà máy (G5) ở service.
import { Body, Controller, Get, Inject, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import {
  CreateDemandOverrideDto,
  DemandOverrideHistoryQueryDto,
  DemandOverrideHistoryView,
  DemandOverrideItemView,
  DemandOverrideListItemView,
  ListDemandOverridesQueryDto,
} from '../dto/demand-override.dto.js';
import type { DemandOverrideListRow } from '../ports.js';
import { CreateDemandOverrideService } from '../services/create-demand-override.service.js';
import { GetDemandOverrideHistoryService, type DemandOverrideHistory } from '../services/get-demand-override-history.service.js';
import { ListDemandOverridesService } from '../services/list-demand-overrides.service.js';
import type { DemandOverrideView } from '../services/override-view.js';

@ApiTags('Nhu cầu sửa tay')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('demand-overrides')
export class DemandOverridesController {
  constructor(
    @Inject(ListDemandOverridesService) private readonly listOverrides: ListDemandOverridesService,
    @Inject(GetDemandOverrideHistoryService) private readonly getHistory: GetDemandOverrideHistoryService,
    @Inject(CreateDemandOverrideService) private readonly createOverride: CreateDemandOverrideService,
  ) {}

  @Get()
  @RequirePermission('position.view')
  @ApiOperation({
    summary: 'Danh sách dòng nhu cầu tháng sửa tay',
    description:
      'Quyền position.view (4 vai trò; FACTORY chỉ nhà máy được gán). Mỗi lần sửa hoặc bỏ là một dòng (bảng chỉ thêm dòng). Lọc nhà máy, nguyên liệu, tháng; tìm mã NL, tên NL, lý do, người sửa; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Các dòng của trang + meta phân trang', DemandOverrideListItemView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền position.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListDemandOverridesQueryDto): Promise<ApiResult<DemandOverrideListRow[]>> {
    const { items, meta } = await this.listOverrides.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      factoryId: query.factoryId,
      materialId: query.materialId,
      month: query.month,
    });
    return paginated(items, meta);
  }

  @Get('history')
  @RequirePermission('position.view')
  @ApiOperation({
    summary: 'Lịch sử nhu cầu sửa tay của một cặp',
    description:
      'Quyền position.view. Mọi dòng của cặp (mỗi lần sửa hoặc bỏ là một dòng, dòng cũ không đổi) và thông tin để sửa: tháng sửa được (tháng của ngày chốt mới nhất và tháng sau, BR-05b), ngày áp dụng mặc định, trạng thái hiện tại của từng tháng.',
  })
  @ApiEnvelope(200, 'Lịch sử và các tháng sửa được', DemandOverrideHistoryView)
  @ApiError(400, 'Thiếu factoryId hoặc materialId', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền position.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Cặp nhà máy – nguyên liệu không có', 'NOT_FOUND')
  async history(@CurrentUser() user: SessionUser, @Query() query: DemandOverrideHistoryQueryDto): Promise<ApiResult<DemandOverrideHistory>> {
    return ok(await this.getHistory.execute({ user: toAuthUser(user), factoryId: query.factoryId, materialId: query.materialId }));
  }

  @Post()
  @RequirePermission('demand-override.edit')
  @ApiOperation({
    summary: 'Sửa hoặc bỏ nhu cầu tháng',
    description:
      'Quyền demand-override.edit (PLANNER, FACTORY nhà máy gán; ADMIN và VIEWER không). Thêm MỘT dòng mới (BR-05a, BR-05b); không sửa dòng cũ. demandKg = null là bỏ sửa tay, dùng lại Forecast. Tháng: tháng của ngày chốt mới nhất hoặc tháng sau. Ngày áp dụng bỏ trống = max(ngày chốt mới nhất, ngày 1 của tháng). Ghi nhật ký giá trị cũ / mới cùng transaction (BR-53). DOI, mức tính lại ở GET /position.',
  })
  @ApiEnvelope(201, 'Dòng vừa thêm', DemandOverrideItemView)
  @ApiError(400, 'kg âm, thiếu lý do, tháng hoặc ngày áp dụng không được sửa, nhà máy hoặc nguyên liệu đã ngừng dùng', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền demand-override.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Cặp nhà máy – nguyên liệu không có', 'NOT_FOUND')
  @ApiError(409, 'Bỏ sửa tay khi tháng đó đang không có số sửa tay', 'CONFLICT')
  async create(@CurrentUser() user: SessionUser, @Body() body: CreateDemandOverrideDto, @Req() req: Request): Promise<ApiResult<DemandOverrideView>> {
    const created = await this.createOverride.execute({ user, ipAddress: clientIp(req), body: { ...body } });
    return ok(created, body.demandKg === null ? 'Đã bỏ nhu cầu sửa tay' : 'Đã lưu nhu cầu sửa tay');
  }
}
