// Lớp 1: /api/v1/transfers — tra cứu TO (plan TASK-TO). Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL,
// không quy tắc nghiệp vụ. Quyền transfer.view kiểm ở Guard; phạm vi nhà máy (BR-45) kiểm ở service.
import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { ListTransfersQueryDto, TransferDetailView, TransferLineView } from '../dto/transfer.dto.js';
import { GetTransferDetailService, type TransferDetail } from '../services/get-transfer-detail.service.js';
import { ListTransfersService } from '../services/list-transfers.service.js';
import type { TransferLineView as TransferLineModel } from '../services/transfer-view.js';

@ApiTags('Điều chuyển (TO)')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền transfer.view, hoặc TO ngoài phạm vi nhà máy', 'FORBIDDEN')
@Controller('transfers')
export class TransfersController {
  constructor(
    @Inject(ListTransfersService) private readonly listTransfers: ListTransfersService,
    @Inject(GetTransferDetailService) private readonly getDetail: GetTransferDetailService,
  ) {}

  @Get()
  @RequirePermission('transfer.view')
  @ApiOperation({
    summary: 'Danh sách TO theo dòng (số TO, nguyên liệu)',
    description:
      'Quyền transfer.view. Lọc trạng thái, kho đi, kho đến, nguyên liệu, Category, Nhóm, khoảng ngày xuất, chỉ đang đi đường; tìm số TO, mã và tên NL; sắp xếp; phân trang (all / 50 / 20 / 10). ASSIGNED chỉ thấy TO chạm nhà máy được gán (BR-45).',
  })
  @ApiListEnvelope(200, 'Dòng TO của trang + meta phân trang', TransferLineView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListTransfersQueryDto): Promise<ApiResult<TransferLineModel[]>> {
    const { items, meta } = await this.listTransfers.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      status: query.status,
      fromFactoryId: query.fromFactoryId,
      toFactoryId: query.toFactoryId,
      materialId: query.materialId,
      category: query.category,
      materialGroup: query.materialGroup,
      shippedFrom: query.shippedFrom,
      shippedTo: query.shippedTo,
      inTransitOnly: query.inTransitOnly,
    });
    return paginated(items, meta);
  }

  @Get(':transferNumber')
  @RequirePermission('transfer.view')
  @ApiOperation({
    summary: 'Chi tiết một TO',
    description: 'Quyền transfer.view. Trả đầu trang (kho đi, kho đến, trạng thái tổng hợp) và các dòng nguyên liệu của số TO.',
  })
  @ApiEnvelope(200, 'Chi tiết TO', TransferDetailView)
  @ApiError(404, 'Không có TO với số này', 'NOT_FOUND')
  @ApiError(403, 'TO ngoài phạm vi nhà máy được gán', 'FORBIDDEN')
  async detail(@CurrentUser() user: SessionUser, @Param('transferNumber') transferNumber: string): Promise<ApiResult<TransferDetail>> {
    const detail = await this.getDetail.execute({ user: toAuthUser(user), transferNumber });
    return ok(detail);
  }
}
