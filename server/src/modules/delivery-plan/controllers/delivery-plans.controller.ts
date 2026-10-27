// Lớp 1: /api/v1/delivery-plans — xem lưới tuần, PO còn lại, lưu cả lưới (F07, đặc tả 5.7).
// Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền delivery-plan.view / .edit kiểm ở Guard;
// phạm vi nhà máy (G5) kiểm ở service. GET /delivery-plans/suggestions (Đề xuất lịch giao, F04c) chỉ đọc, quyền delivery-plan.edit.
import { Body, Controller, Get, Inject, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { DeliveryPlanWeekView, GetPlanWeekQueryDto, PoOptionsQueryDto, PoOptionView, SavePlanWeekDto, SavePlanWeekView, SuggestionsQueryDto, SuggestPlanWeekView } from '../dto/delivery-plan.dto.js';
import { GetPlanWeekService } from '../services/get-plan-week.service.js';
import { ListPoOptionsService, type PlanPoOption } from '../services/list-po-options.service.js';
import type { DeliveryPlanWeek } from '../services/plan-week.js';
import { SavePlanWeekService, type SavePlanWeekResult } from '../services/save-plan-week.service.js';
import { SuggestPlanWeekService, type SuggestPlanWeekResult } from '../services/suggest-plan-week.service.js';

@ApiTags('Kế hoạch giao')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('delivery-plans')
export class DeliveryPlansController {
  constructor(
    @Inject(GetPlanWeekService) private readonly getWeek: GetPlanWeekService,
    @Inject(ListPoOptionsService) private readonly listPoOptions: ListPoOptionsService,
    @Inject(SavePlanWeekService) private readonly saveWeek: SavePlanWeekService,
    @Inject(SuggestPlanWeekService) private readonly suggest: SuggestPlanWeekService,
  ) {}

  @Get()
  @RequirePermission('delivery-plan.view')
  @ApiOperation({
    summary: 'Lưới kế hoạch giao một tuần (Thứ 2 → CN)',
    description:
      'Quyền delivery-plan.view (ADMIN, PLANNER, VIEWER mọi nhà máy; FACTORY nhà máy được gán). Lượng theo TẤN (BR-33), mỗi dòng kèm đã nhận theo ngày nhận thực tế và còn thiếu (BR-26b). lastUpdatedAt là mốc chống ghi đè: gửi lại nguyên giá trị khi PUT. Lọc nhà máy, nguyên liệu, nhà cung cấp; tìm mã, tên, số PO, ghi chú. Lưới không phân trang (Q-023 chờ chủ dự án chốt).',
  })
  @ApiEnvelope(200, 'Lưới tuần: dòng, kế hoạch, đã nhận, còn thiếu (tấn) và mốc lastUpdatedAt', DeliveryPlanWeekView)
  @ApiError(400, 'Tham số không hợp lệ hoặc weekStart không phải Thứ 2', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền delivery-plan.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async week(@CurrentUser() user: SessionUser, @Query() query: GetPlanWeekQueryDto): Promise<ApiResult<DeliveryPlanWeek>> {
    return ok(
      await this.getWeek.execute({
        user: toAuthUser(user),
        weekStart: query.weekStart,
        factoryId: query.factoryId,
        materialId: query.materialId,
        supplierId: query.supplierId,
        search: query.search?.trim() || undefined,
      }),
    );
  }

  @Get('po-options')
  @RequirePermission('delivery-plan.view')
  @ApiOperation({
    summary: 'PO còn lại của một cặp nhà máy – nguyên liệu',
    description:
      'Quyền delivery-plan.view. PO còn lại > 0 ở bản PO Pending mới nhất, xếp FIFO theo ngày tạo PO (cũ trước). Lượng còn lại theo TẤN (BR-33). Chọn PO thì nhà cung cấp điền theo PO.',
  })
  @ApiListEnvelope(200, 'Danh sách PO còn lại (không phân trang)', PoOptionView, false)
  @ApiError(400, 'Thiếu hoặc sai factoryId, materialId', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền delivery-plan.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async poOptions(@CurrentUser() user: SessionUser, @Query() query: PoOptionsQueryDto): Promise<ApiResult<PlanPoOption[]>> {
    return ok(await this.listPoOptions.execute({ user: toAuthUser(user), factoryId: query.factoryId, materialId: query.materialId }));
  }

  @Get('suggestions')
  @RequirePermission('delivery-plan.edit')
  @ApiOperation({
    summary: 'Đề xuất lịch giao cho lưới tuần (nút "Đề xuất")',
    description:
      'CHỈ ĐỌC, không ghi CSDL. Quyền delivery-plan.edit (PLANNER mọi nhà máy; FACTORY nhà máy được gán; ADMIN, VIEWER không có). C = ngày chốt mới nhất; E = max(C+1, hôm nay); H = Chủ nhật của tuần (BR-36, BR-36a, BR-36b, BR-36c). Với mỗi cặp đang theo dõi trong phạm vi và bộ lọc: các lần giao có ngày trong tuần (tấn, tối đa 3 số lẻ, mỗi PO một dòng) kèm giải thích, số lần giao trước tuần, và thiếu nguồn (PO còn lại không đủ; không tự tạo đề nghị mua). Tuần đã qua hoặc chưa có ngày chốt: status PAST_WEEK / NO_SNAPSHOT, không có cặp nào.',
  })
  @ApiEnvelope(200, 'Đề xuất theo cặp, hoặc lý do không đề xuất', SuggestPlanWeekView)
  @ApiError(400, 'weekStart thiếu, sai định dạng hoặc không phải Thứ 2', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền delivery-plan.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async suggestions(@CurrentUser() user: SessionUser, @Query() query: SuggestionsQueryDto): Promise<ApiResult<SuggestPlanWeekResult>> {
    return ok(await this.suggest.execute({ user: toAuthUser(user), weekStart: query.weekStart, factoryId: query.factoryId, materialId: query.materialId }));
  }

  @Put()
  @RequirePermission('delivery-plan.edit')
  @ApiOperation({
    summary: 'Lưu cả lưới kế hoạch giao một tuần',
    description:
      'Quyền delivery-plan.edit (PLANNER mọi nhà máy; FACTORY nhà máy được gán; ADMIN, VIEWER không có). Gửi TOÀN BỘ dòng của phạm vi lưu (tuần + nhà máy + nguyên liệu nếu có): dòng cũ không còn trong lưới bị xóa. Ghi cả lưới trong MỘT transaction cùng nhật ký (BR-53): một dòng lỗi → 400, không ghi dòng nào. Tấn > 0, tối đa 3 số lẻ (BR-26c). Vượt PO còn lại (BR-26d) vẫn lưu, trả kèm cảnh báo. Gửi kèm lastUpdatedAt của lần GET: người khác đã lưu tuần này trước → 409, không ghi gì (Q-003 b).',
  })
  @ApiEnvelope(200, 'Đã lưu: mốc mới, số dòng đổi, cảnh báo vượt PO', SavePlanWeekView)
  @ApiError(400, 'Dữ liệu sai (kèm lỗi theo lines[i].field); không ghi dòng nào', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền delivery-plan.edit, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(409, 'Trùng PO cùng ngày trong lưới, hoặc "Lưới đã được người khác lưu, tải lại"; không ghi dòng nào', 'CONFLICT')
  async save(@CurrentUser() user: SessionUser, @Body() body: SavePlanWeekDto, @Req() req: Request): Promise<ApiResult<SavePlanWeekResult>> {
    const { lastUpdatedAt, ...grid } = body;
    const saved = await this.saveWeek.execute({ user, ipAddress: clientIp(req), body: { ...grid }, lastUpdatedAt: lastUpdatedAt ?? null });
    return ok(saved, saved.changedCells > 0 ? 'Đã lưu kế hoạch giao' : 'Không có thay đổi');
  }
}
