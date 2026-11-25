// Lớp 1: /api/v1/nav-counts — số đếm cạnh mục thanh bên (B7). Chỉ nhận request, gọi service, trả gói phản hồi.
// Mọi người đã đăng nhập gọi được; mỗi số chỉ có khi người gọi có quyền xem mục tương ứng (kiểm ở service), và đã lọc theo phạm vi nhà máy (G5).
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { CurrentUser } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { NavCountsView } from '../dto/nav-counts.dto.js';
import { GetNavCountsService, type NavCountsView as NavCountsModel } from '../services/get-nav-counts.service.js';

@ApiTags('Số đếm thanh bên')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('nav-counts')
export class NavCountsController {
  constructor(@Inject(GetNavCountsService) private readonly getCounts: GetNavCountsService) {}

  @Get()
  @ApiOperation({
    summary: 'Số đếm cạnh mục thanh bên: cặp Nguy cấp, đề nghị điều chuyển SENT, đề nghị mua SENT',
    description:
      'Đã đăng nhập là gọi được. Mỗi số chỉ có khi người gọi có quyền xem mục đó (position.view; transfer.view + transfer-request.view; purchase-request.view), nếu không là null. Đếm theo phạm vi nhà máy của người gọi (FACTORY chỉ đếm nhà máy được gán). Số Nguy cấp lấy từ vị thế đã tính ở domain, không tính lại (BR-10).',
  })
  @ApiEnvelope(200, 'Số đếm', NavCountsView)
  async get(@CurrentUser() user: SessionUser): Promise<ApiResult<NavCountsModel>> {
    return ok(await this.getCounts.execute(toAuthUser(user)));
  }
}
