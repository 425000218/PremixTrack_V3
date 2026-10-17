// Lớp 1: GET /api/v1/factory-materials — cặp nhà máy – nguyên liệu kèm trạng thái theo dõi, chỉ xem (DM-09, BR-31).
// A5: mọi người đã đăng nhập; dữ liệu lọc theo phạm vi nhà máy, factoryId ngoài phạm vi → 403 (đặc tả 3.4).
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { CurrentUser } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { FactoryMaterialView, ListFactoryMaterialsQueryDto } from '../dto/catalog.dto.js';
import type { FactoryMaterial } from '../ports.js';
import { ListFactoryMaterialsService } from '../services/list-factory-materials.service.js';

@ApiTags('Danh mục')
@ApiBearerAuth()
@Controller('factory-materials')
export class FactoryMaterialsController {
  constructor(@Inject(ListFactoryMaterialsService) private readonly listPairs: ListFactoryMaterialsService) {}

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
}
