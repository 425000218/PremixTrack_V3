// Lớp 1: /api/v1/blocks — lệnh khóa hàng (F06, đặc tả 5.6). Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL,
// không quy tắc nghiệp vụ. Quyền block.view / block.create / block.release kiểm ở Guard; phạm vi nhà máy (G5) kiểm ở service.
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseIntPipe, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { BlockItemView, BlockSummaryQueryDto, BlockSummaryView, CreateBlockDto, ListBlocksQueryDto, ReleaseBlockDto } from '../dto/block.dto.js';
import type { BlockView } from '../services/block-view.js';
import { CreateBlockService } from '../services/create-block.service.js';
import { ListBlocksService } from '../services/list-blocks.service.js';
import { ReleaseBlockService } from '../services/release-block.service.js';
import { SummarizeBlocksService } from '../services/summarize-blocks.service.js';

@ApiTags('Tồn bị khóa')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('blocks')
export class BlocksController {
  constructor(
    @Inject(ListBlocksService) private readonly listBlocks: ListBlocksService,
    @Inject(SummarizeBlocksService) private readonly summarizeBlocks: SummarizeBlocksService,
    @Inject(CreateBlockService) private readonly createBlock: CreateBlockService,
    @Inject(ReleaseBlockService) private readonly releaseBlock: ReleaseBlockService,
  ) {}

  @Get()
  @RequirePermission('block.view')
  @ApiOperation({
    summary: 'Danh sách lệnh khóa hàng',
    description:
      'Quyền block.view (4 vai trò; FACTORY chỉ nhà máy được gán). Lọc nhà máy, nguyên liệu, trạng thái (ACTIVE / RELEASED, suy ra từ EndDate); tìm mã NL, tên NL, lý do; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Lệnh khóa của trang + meta phân trang', BlockItemView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền block.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListBlocksQueryDto): Promise<ApiResult<BlockView[]>> {
    const { items, meta } = await this.listBlocks.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      factoryId: query.factoryId,
      materialId: query.materialId,
      status: query.status,
    });
    return paginated(items, meta);
  }

  @Get('summary')
  @RequirePermission('block.view')
  @ApiOperation({
    summary: 'Số tóm tắt cho 3 thẻ của màn Tồn bị khóa',
    description:
      'Quyền block.view (FACTORY chỉ nhà máy được gán). Cùng bộ lọc nhà máy, nguyên liệu, tìm kiếm với GET /blocks nhưng không lọc trạng thái: số lệnh đang khóa, tổng kg đang khóa, số lệnh đã mở khóa (BR-28). Số do SP đếm và cộng.',
  })
  @ApiEnvelope(200, 'Số lệnh đang khóa, tổng kg đang khóa, số lệnh đã mở', BlockSummaryView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền block.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async summary(@CurrentUser() user: SessionUser, @Query() query: BlockSummaryQueryDto): Promise<ApiResult<BlockSummaryView>> {
    return ok(await this.summarizeBlocks.execute({ user: toAuthUser(user), search: query.search, factoryId: query.factoryId, materialId: query.materialId }));
  }

  @Post()
  @RequirePermission('block.create')
  @ApiOperation({
    summary: 'Khóa hàng',
    description:
      'Quyền block.create (PLANNER, FACTORY nhà máy gán). BR-28a: tổng lệnh đang khóa của cặp cộng lệnh mới không được vượt SOH ở ngày chốt mới nhất; kiểm và ghi cùng một transaction. Vượt → 400 kèm số kg tối đa còn khóa được; chưa có SOH → 400, không khóa.',
  })
  @ApiEnvelope(201, 'Lệnh khóa vừa tạo', BlockItemView)
  @ApiError(400, 'Dữ liệu sai, vượt SOH (kèm số kg tối đa còn khóa được) hoặc chưa có số tồn', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền block.create, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async create(@CurrentUser() user: SessionUser, @Body() body: CreateBlockDto, @Req() req: Request): Promise<ApiResult<BlockView>> {
    const block = await this.createBlock.execute({ user, ipAddress: clientIp(req), ...body });
    return ok(block, 'Đã khóa hàng');
  }

  @Post(':id/release')
  @RequirePermission('block.release')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mở khóa',
    description:
      'Quyền block.release (PLANNER, FACTORY nhà máy gán). Ghi ngày kết thúc (≥ ngày bắt đầu), người mở, thời điểm; tồn khả dụng hoàn lại từ ngày kết thúc (BR-04). Sửa số kg không có: mở khóa rồi tạo lệnh mới.',
  })
  @ApiEnvelope(200, 'Lệnh khóa sau khi mở', BlockItemView)
  @ApiError(400, 'Thiếu hoặc sai ngày kết thúc, hoặc ngày kết thúc trước ngày bắt đầu', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền block.release, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có lệnh khóa này', 'NOT_FOUND')
  @ApiError(409, 'Lệnh đã được mở khóa', 'CONFLICT')
  async release(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ReleaseBlockDto,
    @Req() req: Request,
  ): Promise<ApiResult<BlockView>> {
    const block = await this.releaseBlock.execute({ user, ipAddress: clientIp(req), blockId: id, endDate: body.endDate, note: body.note });
    return ok(block, 'Đã mở khóa');
  }
}
