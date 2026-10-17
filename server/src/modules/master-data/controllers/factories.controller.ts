// Lớp 1: GET /api/v1/factories — danh sách nhà máy (A5: mọi người đã đăng nhập; dữ liệu lọc theo phạm vi nhà máy).
// Bước 2 làm sớm cho ô chọn nhà máy ở màn hình Tài khoản (plan TASK-B02 D2); bước 3 dùng cho màn hình Danh mục.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { CurrentUser } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { FactoryView, ListFactoriesQueryDto } from '../dto/factory.dto.js';
import type { Factory } from '../ports.js';
import { ListFactoriesService } from '../services/list-factories.service.js';

@ApiTags('Danh mục')
@ApiBearerAuth()
@Controller('factories')
export class FactoriesController {
  constructor(@Inject(ListFactoriesService) private readonly listFactories: ListFactoriesService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách nhà máy',
    description: 'Mọi người đã đăng nhập (A5). Vai trò phạm vi ASSIGNED chỉ thấy nhà máy được gán. Phân trang, sắp xếp, lọc vùng, trạng thái; tìm mã, tên.',
  })
  @ApiListEnvelope(200, 'Nhà máy của trang + meta phân trang', FactoryView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListFactoriesQueryDto): Promise<ApiResult<Factory[]>> {
    const { items, meta } = await this.listFactories.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      region: query.region,
      isActive: query.isActive,
    });
    return paginated(items, meta);
  }
}
