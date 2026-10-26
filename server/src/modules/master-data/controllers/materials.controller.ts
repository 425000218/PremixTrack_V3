// Lớp 1: GET /api/v1/materials, /materials/categories — danh mục nguyên liệu chỉ xem (BR-31, BR-32).
// A5: mọi người đã đăng nhập (dùng làm ô chọn ở nhiều màn hình); quyền catalog.view chỉ quyết hiện màn hình Danh mục.
import { Body, Controller, Get, Inject, Param, ParseIntPipe, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import { MaterialAttributesView, UpdateMaterialDto } from '../dto/catalog-write.dto.js';
import { ListMaterialsQueryDto, MaterialView } from '../dto/catalog.dto.js';
import type { Material } from '../ports.js';
import { ListMaterialCategoriesService } from '../services/list-material-categories.service.js';
import { ListMaterialsService } from '../services/list-materials.service.js';
import { UpdateMaterialAttributesService } from '../services/update-material-attributes.service.js';

@ApiTags('Danh mục')
@ApiBearerAuth()
@Controller('materials')
export class MaterialsController {
  constructor(
    @Inject(ListMaterialsService) private readonly listMaterials: ListMaterialsService,
    @Inject(ListMaterialCategoriesService) private readonly listCategories: ListMaterialCategoriesService,
    @Inject(UpdateMaterialAttributesService) private readonly updateAttributes: UpdateMaterialAttributesService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Danh sách nguyên liệu',
    description: 'Mọi người đã đăng nhập (A5); danh mục chung, không lọc theo nhà máy. Phân trang, sắp xếp; lọc Category, Nhóm, trạng thái; tìm mã, tên.',
  })
  @ApiListEnvelope(200, 'Nguyên liệu của trang + meta phân trang', MaterialView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  async list(@Query() query: ListMaterialsQueryDto): Promise<ApiResult<Material[]>> {
    const { items, meta } = await this.listMaterials.execute({
      page: toPageRequest(query),
      category: query.category || undefined,
      materialGroup: query.materialGroup,
      isActive: query.isActive,
    });
    return paginated(items, meta);
  }

  @Get('categories')
  @ApiOperation({ summary: 'Các giá trị Category', description: 'Dùng cho ô lọc Category (BR-32). Mọi người đã đăng nhập (A5).' })
  @ApiResponse({
    status: 200,
    description: 'Category khác nhau, đã sắp xếp',
    schema: {
      type: 'object',
      required: ['success', 'message', 'data'],
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string' },
        data: { type: 'array', items: { type: 'string' } },
      },
    },
  })
  @ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
  async categories(): Promise<ApiResult<string[]>> {
    return ok(await this.listCategories.execute());
  }

  @Put(':id')
  @RequirePermission('material.edit')
  @ApiOperation({
    summary: 'Sửa thuộc tính nguyên liệu',
    description:
      'Quyền material.edit (ADMIN). Chỉ PIC và số lẻ hiển thị (BR-31, AC-ADM-05.5); mã, tên, Category, Nhóm lấy từ Master Data nên gửi trường khác → 400 (AC-02.01). Nạp lại Master không ghi đè hai trường này. Ghi nhật ký cũ/mới (BR-53).',
  })
  @ApiEnvelope(200, 'Thuộc tính sau khi sửa', MaterialAttributesView)
  @ApiError(400, 'PIC quá 100 ký tự, số lẻ ngoài 0–3, hoặc có trường không được sửa', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền material.edit', 'FORBIDDEN')
  @ApiError(404, 'Không có nguyên liệu này', 'NOT_FOUND')
  async update(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: UpdateMaterialDto,
    @Req() req: Request,
  ): Promise<ApiResult<MaterialAttributesView>> {
    const result = await this.updateAttributes.execute({ user, ipAddress: clientIp(req), materialId: id, body: { ...body } });
    return ok(result, 'Đã lưu thuộc tính nguyên liệu');
  }
}
