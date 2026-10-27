// Lớp 1: /api/v1/purchase-needs — danh sách cần mua (F08b, US-SUP-10, đặc tả 5.9; Q-027, Q-028).
// Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền purchase-need.view / .edit kiểm ở Guard;
// phạm vi nhà máy (G5) kiểm ở service.
import { Body, Controller, Get, Inject, Param, ParseIntPipe, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { AddNeedDto, ChangeNeedStatusDto, ListNeedsQueryDto, PurchaseNeedView } from '../dto/purchase-need.dto.js';
import type { PurchaseNeedRecord } from '../ports.js';
import { AddPurchaseNeedService } from '../services/add-purchase-need.service.js';
import { ChangeNeedStatusService } from '../services/change-need-status.service.js';
import { ListPurchaseNeedsService } from '../services/list-purchase-needs.service.js';

@ApiTags('Danh sách cần mua')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('purchase-needs')
export class PurchaseNeedsController {
  constructor(
    @Inject(ListPurchaseNeedsService) private readonly listNeeds: ListPurchaseNeedsService,
    @Inject(AddPurchaseNeedService) private readonly addNeed: AddPurchaseNeedService,
    @Inject(ChangeNeedStatusService) private readonly changeStatus: ChangeNeedStatusService,
  ) {}

  @Get()
  @RequirePermission('purchase-need.view')
  @ApiOperation({
    summary: 'Danh sách cần mua',
    description:
      'Quyền purchase-need.view (ADMIN, PLANNER). Lọc trạng thái (WAITING, CONVERTED, DROPPED), nhà máy; tìm mã NL, tên NL, mã nhà máy; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Dòng cần mua của trang + meta phân trang', PurchaseNeedView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-need.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListNeedsQueryDto): Promise<ApiResult<PurchaseNeedRecord[]>> {
    const { items, meta } = await this.listNeeds.execute({ user: toAuthUser(user), page: toPageRequest(query), status: query.status, factoryId: query.factoryId });
    return paginated(items, meta);
  }

  @Post()
  @RequirePermission('purchase-need.edit')
  @ApiOperation({
    summary: 'Đưa một cặp thiếu nguồn vào danh sách cần mua',
    description:
      'Quyền purchase-need.edit (PLANNER). Body CHỈ gồm factoryId, materialId: server tự tính lượng thiếu tới hết 28 ngày dự phóng + mức an toàn (E = C+1, H = C+28, ngày chốt mới nhất; BR-34, BR-35, BR-36), không nhận lượng từ client. Mỗi cặp một dòng WAITING: chưa có → 201 thêm dòng; đã có → 200 cập nhật lượng và ngày chốt, không thêm dòng. Cặp không còn thiếu → 400. Không tự tạo đề nghị mua.',
  })
  @ApiEnvelope(201, 'Dòng cần mua vừa thêm', PurchaseNeedView)
  @ApiEnvelope(200, 'Dòng WAITING có sẵn của cặp, đã cập nhật lượng', PurchaseNeedView)
  @ApiError(400, 'Body sai, hoặc cặp không còn thiếu nguồn tới hết 28 ngày', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-need.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Chưa có ngày chốt, hoặc cặp không có hoặc chưa được theo dõi', 'NOT_FOUND')
  async add(
    @CurrentUser() user: SessionUser,
    @Body() body: AddNeedDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<ApiResult<PurchaseNeedRecord>> {
    const { need, created } = await this.addNeed.execute({ user, ipAddress: clientIp(req), body: { ...body } });
    res.status(created ? 201 : 200);
    return ok(need, created ? 'Đã đưa vào danh sách cần mua' : 'Đã cập nhật lượng thiếu của cặp đang chờ');
  }

  @Put(':id/status')
  @RequirePermission('purchase-need.edit')
  @ApiOperation({
    summary: 'Đổi trạng thái dòng cần mua',
    description:
      'Quyền purchase-need.edit (PLANNER). Chỉ dòng WAITING đổi được: sang CONVERTED (đã chuyển) hoặc DROPPED (bỏ). Hai trạng thái sau là trạng thái cuối → 409. ĐÃ CHUYỂN chỉ là nhãn, hệ thống không tự tạo đề nghị mua.',
  })
  @ApiEnvelope(200, 'Dòng sau khi đổi', PurchaseNeedView)
  @ApiError(400, 'Trạng thái đích sai', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-need.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có dòng này', 'NOT_FOUND')
  @ApiError(409, 'Dòng đã ở trạng thái cuối', 'CONFLICT')
  async status(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ChangeNeedStatusDto,
    @Req() req: Request,
  ): Promise<ApiResult<PurchaseNeedRecord>> {
    const changed = await this.changeStatus.execute({ user, ipAddress: clientIp(req), needId: id, body: { ...body } });
    return ok(changed, 'Đã đổi trạng thái');
  }
}
