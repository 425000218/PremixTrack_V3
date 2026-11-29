// Lớp 1: /api/v1/purchase-requests — gợi ý, tạo, danh sách, đổi trạng thái, xuất Excel đề nghị mua (F08, đặc tả 5.8, 6.4).
// Chỉ nhận request, gọi service, trả gói phản hồi hoặc file. Không SQL, không quy tắc nghiệp vụ. Quyền purchase-request.view / .create /
// .status / .export kiểm ở Guard; phạm vi nhà máy (G5) kiểm ở service.
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseIntPipe, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import type { ErpSendResult, ErpStatusView } from '../domain/erpPurchaseRequest.js';
import {
  ChangeStatusDto,
  CreatedPurchaseRequestView,
  CreateRequestsDto,
  ErpSendResultView,
  ErpStatusViewDto,
  ExportRequestsDto,
  ListRequestsQueryDto,
  ListSuggestionsQueryDto,
  PurchaseRequestView,
  SuggestionView,
} from '../dto/purchase-request.dto.js';
import type { PurchaseRequestRecord } from '../ports.js';
import { ChangeRequestStatusService } from '../services/change-request-status.service.js';
import { CreatePurchaseRequestsService, type CreatedPurchaseRequest } from '../services/create-purchase-requests.service.js';
import { GetPurchaseRequestErpStatusService } from '../services/get-purchase-request-erp-status.service.js';
import { SendPurchaseRequestToErpService } from '../services/send-purchase-request-to-erp.service.js';
import { ExportPurchaseRequestsService, XLSX_CONTENT_TYPE } from '../services/export-purchase-requests.service.js';
import { ListPurchaseRequestsService } from '../services/list-purchase-requests.service.js';
import { ListSuggestionsService } from '../services/list-suggestions.service.js';
import type { SuggestionRow } from '../services/suggestion-query.js';

@ApiTags('Đề nghị mua')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('purchase-requests')
export class PurchaseRequestsController {
  constructor(
    @Inject(ListSuggestionsService) private readonly listSuggestions: ListSuggestionsService,
    @Inject(CreatePurchaseRequestsService) private readonly createRequests: CreatePurchaseRequestsService,
    @Inject(ListPurchaseRequestsService) private readonly listRequests: ListPurchaseRequestsService,
    @Inject(ChangeRequestStatusService) private readonly changeStatus: ChangeRequestStatusService,
    @Inject(ExportPurchaseRequestsService) private readonly exportRequests: ExportPurchaseRequestsService,
    @Inject(SendPurchaseRequestToErpService) private readonly sendToErp: SendPurchaseRequestToErpService,
    @Inject(GetPurchaseRequestErpStatusService) private readonly erpStatus: GetPurchaseRequestErpStatusService,
  ) {}

  @Get('suggestions')
  @RequirePermission('purchase-request.view')
  @ApiOperation({
    summary: 'Gợi ý mua: các cặp có lượng gợi ý > 0',
    description:
      'Quyền purchase-request.view (ADMIN, PLANNER). Dùng kết quả vị thế đã tính (không tính lại): DOI < Critical → 10 ngày tiêu hao, Critical ≤ DOI ≤ Warning → 8 ngày (BR-25), trừ PO chưa giao và đề nghị SENT của cặp (BR-25a); bằng 0 thì không hiện. Kèm NCC và ngày cần điền sẵn. Lọc nhà máy, mức; tìm mã, tên NL; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Dòng gợi ý của trang + meta phân trang', SuggestionView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-request.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Ngày chốt chưa nạp (hoặc chưa nạp lần nào)', 'NOT_FOUND')
  async suggestions(@CurrentUser() user: SessionUser, @Query() query: ListSuggestionsQueryDto): Promise<ApiResult<SuggestionRow[]>> {
    const { items, meta } = await this.listSuggestions.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      snapshotDate: query.snapshotDate,
      factoryId: query.factoryId,
      level: query.level,
    });
    return paginated(items, meta);
  }

  @Get()
  @RequirePermission('purchase-request.view')
  @ApiOperation({
    summary: 'Danh sách đề nghị mua',
    description:
      'Quyền purchase-request.view (ADMIN, PLANNER). Lọc trạng thái (SENT, MATCHED, EXPIRED, CANCELLED), nhà máy, khoảng ngày tạo; tìm mã đề nghị, số PO, mã NL, tên NL; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Đề nghị của trang + meta phân trang', PurchaseRequestView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-request.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListRequestsQueryDto): Promise<ApiResult<PurchaseRequestRecord[]>> {
    const { items, meta } = await this.listRequests.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      status: query.status,
      factoryId: query.factoryId,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
    });
    return paginated(items, meta);
  }

  @Post()
  @RequirePermission('purchase-request.create')
  @ApiOperation({
    summary: 'Tạo đề nghị mua từ các dòng đã chọn',
    description:
      'Quyền purchase-request.create (PLANNER). Mỗi dòng một đề nghị: mã tự sinh duy nhất (PRyyMMdd-nnn, sinh dưới khóa nên hai request cùng lúc không trùng), trạng thái SENT, ngày tạo = hôm nay. Số kg nguyên > 0; ngày cần không trước hôm nay; mỗi cặp (nhà máy, NL) một dòng. Một dòng lỗi → 400, không ghi dòng nào. Tạo xong mới gửi từng đề nghị sang ERP (best-effort, timeout ≤ 5 s): kết quả ở trường `erp` của từng đề nghị; ERP lỗi hay chưa cấu hình thì đề nghị vẫn đã tạo (201). V3 chỉ gửi thông tin, PO do người mua tạo ở ERP.',
  })
  @ApiEnvelope(201, 'Các đề nghị vừa tạo, theo thứ tự dòng gửi lên, kèm kết quả gửi ERP', CreatedPurchaseRequestView)
  @ApiError(400, 'Dữ liệu sai (kèm lỗi theo lines[i].field); không ghi dòng nào', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-request.create, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(409, 'Trùng mã đề nghị do hai request đến cùng lúc (thử lại)', 'CONFLICT')
  async create(@CurrentUser() user: SessionUser, @Body() body: CreateRequestsDto, @Req() req: Request): Promise<ApiResult<CreatedPurchaseRequest[]>> {
    const created = await this.createRequests.execute({ user, ipAddress: clientIp(req), body: { ...body } });
    return ok(created, `Đã tạo ${created.length} đề nghị mua`);
  }

  @Get(':id/erp')
  @RequirePermission('purchase-request.view')
  @ApiOperation({
    summary: 'Trạng thái phía ERP của một đề nghị mua',
    description:
      'Quyền purchase-request.view. Tra GET /requests/{mã} của ERP với timeout ngắn (~3 s): NOT_CONFIGURED (chưa cấu hình nguồn ghi), NOT_FOUND (ERP chưa có), RECEIVED (đã nhận), PO_CREATED (đã có PO, kèm số PO), UNKNOWN (lỗi hay quá giờ). Chỉ để biết: không đổi trạng thái đề nghị trong V3 (khớp PO vẫn theo BR-27b).',
  })
  @ApiEnvelope(200, 'Trạng thái phía ERP', ErpStatusViewDto)
  @ApiError(403, 'Thiếu quyền purchase-request.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  async erp(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number): Promise<ApiResult<ErpStatusView>> {
    return ok(await this.erpStatus.execute({ user: toAuthUser(user), requestId: id }));
  }

  @Post(':id/erp')
  @RequirePermission('purchase-request.create')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Gửi (lại) một đề nghị mua sang ERP',
    description:
      'Quyền purchase-request.create (PLANNER). Chỉ đề nghị SENT. Gửi cùng mã, cùng nội dung: ERP trả lại bản đã có (REPLAY), không tạo trùng. Lỗi ERP nằm trong kết quả (outcome FAILED, code, message), không phải mã HTTP lỗi.',
  })
  @ApiEnvelope(200, 'Kết quả gửi ERP', ErpSendResultView)
  @ApiError(403, 'Thiếu quyền purchase-request.create, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  @ApiError(409, 'Đề nghị không còn ở trạng thái SENT', 'CONFLICT')
  async resendToErp(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number, @Req() req: Request): Promise<ApiResult<ErpSendResult>> {
    const result = await this.sendToErp.execute({ user, ipAddress: clientIp(req), requestId: id });
    return ok(result, result.message ?? 'Đã gửi ERP');
  }

  @Put(':id/status')
  @RequirePermission('purchase-request.status')
  @ApiOperation({
    summary: 'Đổi trạng thái đề nghị mua',
    description:
      'Quyền purchase-request.status (PLANNER). Chỉ đề nghị SENT đổi được (BR-27a): sang MATCHED (bắt buộc poNumber), EXPIRED hoặc CANCELLED (đổi tay, không tự hết hạn). MATCHED, EXPIRED, CANCELLED là trạng thái cuối → 409.',
  })
  @ApiEnvelope(200, 'Đề nghị sau khi đổi', PurchaseRequestView)
  @ApiError(400, 'Trạng thái đích sai, thiếu số PO khi MATCHED, hoặc có số PO với trạng thái khác', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-request.status, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  @ApiError(409, 'Đề nghị đã ở trạng thái cuối', 'CONFLICT')
  async status(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ChangeStatusDto,
    @Req() req: Request,
  ): Promise<ApiResult<PurchaseRequestRecord>> {
    const changed = await this.changeStatus.execute({ user, ipAddress: clientIp(req), requestId: id, body: { ...body } });
    return ok(changed, 'Đã đổi trạng thái');
  }

  @Post('export')
  @RequirePermission('purchase-request.export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xuất Excel các đề nghị đã chọn',
    description:
      'Quyền purchase-request.export (PLANNER). Trả file .xlsx (không bọc gói JSON): mã đề nghị, nhà máy, mã NL, tên NL, NCC, số kg, ngày cần. Thiếu bất kỳ mã nào → 404, không xuất file thiếu dòng. Ghi nhật ký xuất.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiResponse({ status: 200, description: 'File xlsx (Content-Disposition: attachment)', content: { [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } } } })
  @ApiError(400, 'Danh sách mã không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền purchase-request.export', 'FORBIDDEN')
  @ApiError(404, 'Có đề nghị không tồn tại hoặc ngoài phạm vi được giao', 'NOT_FOUND')
  async export(@CurrentUser() user: SessionUser, @Body() body: ExportRequestsDto, @Req() req: Request, @Res() res: Response): Promise<void> {
    const file = await this.exportRequests.execute({ user, ipAddress: clientIp(req), ids: body.ids });
    res.setHeader('Content-Type', XLSX_CONTENT_TYPE);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Content-Length', String(file.content.length));
    res.status(HttpStatus.OK).send(file.content);
  }
}
