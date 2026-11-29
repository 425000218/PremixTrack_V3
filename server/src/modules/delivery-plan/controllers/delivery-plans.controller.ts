// Lớp 1: /api/v1/delivery-plans — xem lưới tuần, PO còn lại, lưu cả lưới (F07, đặc tả 5.7).
// Chỉ nhận request, gọi service, trả gói phản hồi. Không SQL, không quy tắc nghiệp vụ. Quyền delivery-plan.view / .edit kiểm ở Guard;
// phạm vi nhà máy (G5) kiểm ở service. GET /delivery-plans/suggestions (Đề xuất lịch giao, F04c) chỉ đọc, quyền delivery-plan.edit.
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Post, Put, Query, Req, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import type { UploadedFileLike } from '../../../common/http/xlsx-upload.js';
import { ValidationError } from '../../../common/errors.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { DeliveryPlanWeekView, GetPlanWeekQueryDto, PoOptionsQueryDto, PoOptionView, SavePlanWeekDto, SavePlanWeekView, SaveSnapshotFields, SaveSnapshotUploadBody, SaveSnapshotView, SuggestionsQueryDto, SuggestPlanWeekView } from '../dto/delivery-plan.dto.js';
import { MAX_SNAPSHOT_BYTES } from '../domain/snapshotExport.js';
import { SaveSnapshotImageService, type SaveSnapshotImageResult } from '../services/save-snapshot-image.service.js';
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
    @Inject(SaveSnapshotImageService) private readonly saveSnapshot: SaveSnapshotImageService,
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

  @Post('snapshots')
  @HttpCode(HttpStatus.CREATED)
  @RequirePermission('delivery-plan.view')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_SNAPSHOT_BYTES, files: 1, fields: 3 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ type: SaveSnapshotUploadBody })
  @ApiOperation({
    summary: 'Lưu một ảnh "Chụp lịch" vào thư mục máy chủ',
    description:
      'Quyền delivery-plan.view (như bản FE: ảnh chỉ gồm chuyến người dùng được xem). Ghi <SNAPSHOT_EXPORT_DIR>/<dd-mm-yyyy hôm nay>/lich-giao-<nhãn>-<yyyyMMdd>.png; trùng tên thêm -2, -3…, không ghi đè. Không ghi CSDL. Nhãn có dấu gạch chéo, gạch ngược, ".." hoặc ký tự cấm → 400; nội dung không phải PNG → 400; > 8 MB → 413. SNAPSHOT_EXPORT_DIR trống → 409. Trả đường dẫn tương đối.',
  })
  @ApiEnvelope(201, 'Đã lưu: thư mục ngày, tên file, đường dẫn tương đối', SaveSnapshotView)
  @ApiError(400, 'Nhãn, weekStart hoặc ảnh không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền delivery-plan.view', 'FORBIDDEN')
  @ApiError(409, 'Máy chủ chưa bật thư mục lưu ảnh', 'CONFLICT')
  @ApiError(413, 'Ảnh vượt 8 MB', 'PAYLOAD_TOO_LARGE')
  @ApiError(424, 'Không ghi được vào thư mục máy chủ', 'FOLDER_UNAVAILABLE')
  async snapshot(@UploadedFile() file: UploadedFileLike | undefined, @Body() body: SaveSnapshotFields): Promise<ApiResult<SaveSnapshotImageResult>> {
    if (!file || file.size === 0) throw new ValidationError('Chưa có ảnh', [{ field: 'file', message: 'Chưa có ảnh' }]);
    return ok(await this.saveSnapshot.execute({ label: body.label, weekStart: body.weekStart, content: file.buffer }), 'Đã lưu ảnh vào thư mục máy chủ');
  }
}
