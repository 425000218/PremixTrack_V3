// Lớp 1: /api/v1/suppliers — danh mục nhà cung cấp (BR-31). GET: mọi người đã đăng nhập (A5); quyền catalog.view chỉ quyết hiện màn
// hình Danh mục. PUT /suppliers/:id: sửa lead time (F02b, quyền supplier.edit). Không SQL, không quy tắc nghiệp vụ ở đây.
import { Body, Controller, Get, Inject, Param, ParseIntPipe, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { SupplierLeadTimeView, UpdateSupplierDto } from '../dto/catalog-write.dto.js';
import { ListSuppliersQueryDto, SupplierView } from '../dto/catalog.dto.js';
import type { Supplier } from '../ports.js';
import { ListSuppliersService } from '../services/list-suppliers.service.js';
import { UpdateSupplierLeadTimeService } from '../services/update-supplier-lead-time.service.js';

@ApiTags('Danh mục')
@ApiBearerAuth()
@Controller('suppliers')
export class SuppliersController {
  constructor(
    @Inject(ListSuppliersService) private readonly listSuppliers: ListSuppliersService,
    @Inject(UpdateSupplierLeadTimeService) private readonly updateLeadTime: UpdateSupplierLeadTimeService,
  ) {}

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

  @Put(':id')
  @RequirePermission('supplier.edit')
  @ApiOperation({
    summary: 'Sửa lead time nhà cung cấp',
    description:
      'Quyền supplier.edit (ADMIN). Chỉ lead time 0–365 ngày hoặc null = chưa có (BR-31, AC-ADM-05.5); trường khác → 400. Nạp lại Master không ghi đè lead time. Ghi nhật ký cũ/mới (BR-53).',
  })
  @ApiEnvelope(200, 'Lead time sau khi sửa', SupplierLeadTimeView)
  @ApiError(400, 'Lead time ngoài 0–365, thiếu trường leadTimeDays, hoặc có trường không được sửa', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  @ApiError(403, 'Thiếu quyền supplier.edit', 'FORBIDDEN')
  @ApiError(404, 'Không có nhà cung cấp này', 'NOT_FOUND')
  async update(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateSupplierDto,
    @Req() req: Request,
  ): Promise<ApiResult<SupplierLeadTimeView>> {
    const result = await this.updateLeadTime.execute({ user, ipAddress: clientIp(req), supplierId: id, body: { ...body } });
    return ok(result, 'Đã lưu lead time');
  }
}
