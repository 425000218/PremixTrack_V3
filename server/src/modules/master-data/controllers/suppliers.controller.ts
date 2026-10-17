// Lớp 1: GET /api/v1/suppliers — danh mục nhà cung cấp chỉ xem (BR-31).
// A5: mọi người đã đăng nhập; quyền catalog.view chỉ quyết hiện màn hình Danh mục.
import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { ListSuppliersQueryDto, SupplierView } from '../dto/catalog.dto.js';
import type { Supplier } from '../ports.js';
import { ListSuppliersService } from '../services/list-suppliers.service.js';

@ApiTags('Danh mục')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(@Inject(ListSuppliersService) private readonly listSuppliers: ListSuppliersService) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách nhà cung cấp',
    description:
      'Mọi người đã đăng nhập (A5); danh mục chung, không lọc theo nhà máy. Phân trang, sắp xếp; lọc loại, trạng thái; tìm mã, tên, Vendor Group, quốc gia.',
  })
  @ApiListEnvelope(200, 'Nhà cung cấp của trang + meta phân trang', SupplierView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  async list(@Query() query: ListSuppliersQueryDto): Promise<ApiResult<Supplier[]>> {
    const { items, meta } = await this.listSuppliers.execute({
      page: toPageRequest(query),
      supplierType: query.supplierType,
      isActive: query.isActive,
    });
    return paginated(items, meta);
  }
}
