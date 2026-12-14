// Lớp 1: /api/v1/transfer-requests — đề xuất nguồn, danh sách, tạo, ứng viên khớp TO, đổi trạng thái, xuất Excel đề nghị điều chuyển (F09, M14).
// Chỉ nhận request, gọi service, trả gói phản hồi hoặc file. Không SQL, không quy tắc nghiệp vụ. Quyền transfer-request.view / .create / .status /
// .export kiểm ở Guard; phạm vi nhà máy (BR-66, G5) kiểm ở service. Route cố định (suggestions, export) đặt trước route theo :id.
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Param, ParseIntPipe, Post, Put, Query, Req, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import {
  ApprovedTransferRequestView,
  ApproveTransferRequestDto,
  ChangeTransferStatusDto,
  CreateManualTransferRequestDto,
  CreateTransferRequestDto,
  ExportTransferRequestsDto,
  ListSourcesQueryDto,
  ListTransferRequestsQueryDto,
  ManualTransferOptionsQueryDto,
  ManualTransferOptionsView,
  ManualTransferPreviewQueryDto,
  ManualTransferPreviewView,
  MatchCandidateView,
  TransferRequestTimelineView,
  TransferRequestView,
  TransferSourceView,
} from '../dto/transfer-request.dto.js';
import type { MatchCandidateLine, TransferRequestRecord } from '../ports.js';
import { ApproveTransferRequestService, type ApprovedTransferRequest } from '../services/approve-transfer-request.service.js';
import { ChangeTransferRequestStatusService } from '../services/change-transfer-request-status.service.js';
import { CreateManualTransferRequestService } from '../services/create-manual-transfer-request.service.js';
import { CreateTransferRequestService } from '../services/create-transfer-request.service.js';
import { ExportTransferRequestsService, XLSX_CONTENT_TYPE } from '../services/export-transfer-requests.service.js';
import { GetTransferRequestTimelineService, type TransferRequestTimeline } from '../services/get-transfer-request-timeline.service.js';
import { ListManualTransferOptionsService, type ManualTransferOptions } from '../services/list-manual-transfer-options.service.js';
import { ListMatchCandidatesService } from '../services/list-match-candidates.service.js';
import { ListTransferRequestsService, type TransferRequestListItem } from '../services/list-transfer-requests.service.js';
import { ListTransferSourcesService, type TransferSourceRow } from '../services/list-transfer-sources.service.js';
import { PreviewManualTransferService, type ManualTransferPreviewResult } from '../services/preview-manual-transfer.service.js';

@ApiTags('Đề nghị điều chuyển')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('transfer-requests')
export class TransferRequestsController {
  constructor(
    @Inject(ListTransferSourcesService) private readonly listSources: ListTransferSourcesService,
    @Inject(PreviewManualTransferService) private readonly previewManual: PreviewManualTransferService,
    @Inject(ListTransferRequestsService) private readonly listRequests: ListTransferRequestsService,
    @Inject(CreateTransferRequestService) private readonly createRequest: CreateTransferRequestService,
    @Inject(ListMatchCandidatesService) private readonly listCandidates: ListMatchCandidatesService,
    @Inject(ChangeTransferRequestStatusService) private readonly changeStatus: ChangeTransferRequestStatusService,
    @Inject(ExportTransferRequestsService) private readonly exportRequests: ExportTransferRequestsService,
    @Inject(ApproveTransferRequestService) private readonly approveRequest: ApproveTransferRequestService,
    @Inject(GetTransferRequestTimelineService) private readonly getTimeline: GetTransferRequestTimelineService,
    @Inject(ListManualTransferOptionsService) private readonly listManualOptions: ListManualTransferOptionsService,
    @Inject(CreateManualTransferRequestService) private readonly createManualRequest: CreateManualTransferRequestService,
  ) {}

  @Get('suggestions')
  @RequirePermission('transfer-request.create')
  @ApiOperation({
    summary: 'Đề xuất nguồn điều chuyển cho một cặp nhà máy nhận đang thiếu',
    description:
      'Quyền transfer-request.create (ADMIN, PLANNER) và phạm vi mọi nhà máy (BR-66: đề xuất lộ tồn của nhà máy khác). Mỗi nhà máy cho một dòng độc lập, dư lớn xếp trước. dư(D) = max(0, tồn khả dụng − số ngày Cảnh báo hiệu lực × tiêu hao/ngày − đề nghị SENT đi từ D) (BR-60); thiếu(R) = gợi ý mua BR-25a sau BR-62; đề xuất = min(thiếu, dư), bỏ dòng bằng 0 (BR-61). Nhà máy cho ở mức NO_DEMAND, không có số tồn, không theo dõi hoặc trùng nhà máy nhận không là nguồn. Kèm ngày cần mặc định (BR-64). Trả mảng (không phân trang: tối đa vài dòng, mỗi nhà máy một dòng).',
  })
  @ApiEnvelope(200, 'Danh sách dòng đề xuất (có thể rỗng)', TransferSourceView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.create hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Cặp nhà máy nhận – nguyên liệu không được theo dõi, hoặc chưa nạp ngày chốt', 'NOT_FOUND')
  async suggestions(@CurrentUser() user: SessionUser, @Query() query: ListSourcesQueryDto): Promise<ApiResult<TransferSourceRow[]>> {
    const rows = await this.listSources.execute({ user: toAuthUser(user), factoryId: query.factoryId, materialId: query.materialId, snapshotDate: query.snapshotDate });
    return ok(rows);
  }

  @Get()
  @RequirePermission('transfer-request.view')
  @ApiOperation({
    summary: 'Danh sách đề nghị điều chuyển',
    description:
      'Quyền transfer-request.view (ADMIN, PLANNER, FACTORY, VIEWER). Phạm vi ASSIGNED chỉ thấy đề nghị có nhà máy cho hoặc nhà máy nhận thuộc nhà máy gán (BR-66). Lọc trạng thái, nhà máy cho, nhà máy nhận, nhà máy (cho hoặc nhận), nguyên liệu, khoảng ngày tạo; tìm mã đề nghị, số TO, mã NL, tên NL; sắp xếp; phân trang (all / 50 / 20 / 10). meta.erpWriteConfigured cho biết đã cấu hình nguồn ghi ERP chưa (chỉ đúng/sai).',
  })
  @ApiListEnvelope(200, 'Đề nghị của trang + meta phân trang', TransferRequestView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.view, hoặc factoryId ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListTransferRequestsQueryDto): Promise<ApiResult<TransferRequestListItem[]>> {
    const { items, meta } = await this.listRequests.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      status: query.status,
      fromFactoryId: query.fromFactoryId,
      toFactoryId: query.toFactoryId,
      factoryId: query.factoryId,
      materialId: query.materialId,
      dateFrom: query.dateFrom,
      dateTo: query.dateTo,
    });
    return paginated(items, meta);
  }

  @Post()
  @RequirePermission('transfer-request.create')
  @ApiOperation({
    summary: 'Tạo đề nghị điều chuyển',
    description:
      'Quyền transfer-request.create (ADMIN, PLANNER) và phạm vi mọi nhà máy. Server tính lại lượng dư của nhà máy cho (BR-60, không tin số từ client) và từ chối khi số kg vượt dư (400, nêu số kg tối đa). Trạng thái SENT, mã TRyyMMdd-nnn duy nhất (sinh dưới khóa), ngày tạo = hôm nay; ngày cần bỏ trống = hôm nay + TransferLeadDays (BR-64). Ghi nhật ký cùng transaction.',
  })
  @ApiEnvelope(201, 'Đề nghị vừa tạo (SENT)', TransferRequestView)
  @ApiError(400, 'Dữ liệu sai: kg không nguyên hoặc ≤ 0, hai nhà máy trùng nhau, ngày cần trước hôm nay, nhà máy cho không là nguồn, hoặc kg vượt dư (kèm số kg tối đa)', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.create hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Cặp nhà máy nhận – nguyên liệu không được theo dõi, hoặc chưa nạp ngày chốt', 'NOT_FOUND')
  @ApiError(409, 'Trùng mã đề nghị do hai request đến cùng lúc (thử lại)', 'CONFLICT')
  async create(@CurrentUser() user: SessionUser, @Body() body: CreateTransferRequestDto, @Req() req: Request): Promise<ApiResult<TransferRequestRecord>> {
    const created = await this.createRequest.execute({ user, ipAddress: clientIp(req), body: { ...body } });
    return ok(created, `Đã tạo đề nghị điều chuyển ${created.requestCode}`);
  }

  @Get('manual-options')
  @RequirePermission('transfer-request.create')
  @ApiOperation({
    summary: 'Dữ liệu cho hộp thoại Chuyển hàng của một cặp',
    description:
      'Quyền transfer-request.create (ADMIN, PLANNER) và phạm vi mọi nhà máy (BR-66: trả tồn của nhà máy khác). Tính ở ngày chốt mới nhất (Q-122). Trả nhà máy đang xem và các nhà máy còn dùng đang theo dõi nguyên liệu, mỗi nhà máy kèm trần (BR-72), dư và mức giữ (BR-73). Không phân trang: mỗi nhà máy một dòng.',
  })
  @ApiEnvelope(200, 'Nhà máy đang xem và các nhà máy còn lại', ManualTransferOptionsView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.create hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Cặp đang xem không được theo dõi, hoặc chưa nạp ngày chốt', 'NOT_FOUND')
  async manualOptions(@CurrentUser() user: SessionUser, @Query() query: ManualTransferOptionsQueryDto): Promise<ApiResult<ManualTransferOptions>> {
    return ok(await this.listManualOptions.execute({ user: toAuthUser(user), factoryId: query.factoryId, materialId: query.materialId }));
  }

  @Get('manual-preview')
  @RequirePermission('transfer-request.create')
  @ApiOperation({
    summary: 'Xem trước hai kho trước và sau khi chuyển hàng',
    description:
      'Quyền transfer-request.create (ADMIN, PLANNER) và phạm vi mọi nhà máy (BR-66: trả tồn của nhà máy khác). Tính ở ngày chốt mới nhất (BR-83): kho cho còn lại như BR-73, kho nhận = tồn khả dụng + số kg chuyển; mỗi trạng thái kèm số ngày, ngày hết hàng và mức. Chỉ đọc: không ghi, không giữ chỗ; lúc tạo server kiểm lại (BR-72, BR-73). Không phân trang.',
  })
  @ApiEnvelope(200, 'Kho cho và kho nhận, hiện tại và sau khi chuyển', ManualTransferPreviewView)
  @ApiError(400, 'Tham số không hợp lệ, nhà máy còn lại không theo dõi nguyên liệu, hoặc vượt trần (details.maxKg)', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.create hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Cặp đang xem không được theo dõi, hoặc chưa nạp ngày chốt', 'NOT_FOUND')
  async manualPreview(@CurrentUser() user: SessionUser, @Query() query: ManualTransferPreviewQueryDto): Promise<ApiResult<ManualTransferPreviewResult>> {
    return ok(await this.previewManual.execute({ user: toAuthUser(user), ...query }));
  }

  @Post('manual')
  @RequirePermission('transfer-request.create')
  @ApiOperation({
    summary: 'Tạo đề nghị điều chuyển bằng luồng Chuyển hàng',
    description:
      'Quyền transfer-request.create (ADMIN, PLANNER) và phạm vi mọi nhà máy. Chọn chiều OUT hoặc IN so với nhà máy đang xem (BR-71). Server tính lại trần (BR-72), vượt trần → 400 kèm số kg tối đa ở details.maxKg. Còn lại dưới mức giữ mà thiếu confirmBelowWarning = true → 400, details có confirmBelowWarning, requestedQtyKg, remainingKg, warningReserveKg, capKg (BR-73). Tổng đề nghị SENT vừa đổi → 409. Thành công: đề nghị SENT, ghi nhật ký cùng transaction.',
  })
  @ApiEnvelope(201, 'Đề nghị vừa tạo (SENT)', TransferRequestView)
  @ApiError(400, 'Dữ liệu sai, nhà máy còn lại không theo dõi nguyên liệu, vượt trần, hoặc thiếu xác nhận dưới mức Cảnh báo', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.create hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Cặp đang xem không được theo dõi, hoặc chưa nạp ngày chốt', 'NOT_FOUND')
  @ApiError(409, 'Số liệu đề nghị đang gửi của nhà máy cho vừa đổi, tải lại rồi thử lại', 'CONFLICT')
  async createManual(@CurrentUser() user: SessionUser, @Body() body: CreateManualTransferRequestDto, @Req() req: Request): Promise<ApiResult<TransferRequestRecord>> {
    const created = await this.createManualRequest.execute({ user, ipAddress: clientIp(req), body: { ...body } });
    return ok(created, `Đã tạo đề nghị điều chuyển ${created.requestCode}`);
  }

  @Post('export')
  @RequirePermission('transfer-request.export')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Xuất Excel các đề nghị điều chuyển đã chọn',
    description:
      'Quyền transfer-request.export (ADMIN, PLANNER) và phạm vi mọi nhà máy. Trả file .xlsx (không bọc gói JSON): mã, ngày tạo, nhà máy cho, nhà máy nhận, mã NL, tên NL, số kg (ô số), ngày cần (ô ngày), trạng thái, số TO. Chữ bắt đầu bằng =, +, -, @ được vô hiệu hóa công thức. Thiếu bất kỳ mã nào → 404, không xuất file thiếu dòng.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiResponse({ status: 200, description: 'File xlsx (Content-Disposition: attachment)', content: { [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } } } })
  @ApiError(400, 'Danh sách mã không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.export hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Có đề nghị không tồn tại', 'NOT_FOUND')
  async export(@CurrentUser() user: SessionUser, @Body() body: ExportTransferRequestsDto, @Res() res: Response): Promise<void> {
    const file = await this.exportRequests.execute({ user, ids: body.ids });
    res.setHeader('Content-Type', XLSX_CONTENT_TYPE);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Content-Length', String(file.content.length));
    res.status(HttpStatus.OK).send(file.content);
  }

  @Get(':id/match-candidates')
  @RequirePermission('transfer-request.view')
  @ApiOperation({
    summary: 'Gợi ý TO khớp với một đề nghị điều chuyển',
    description:
      'Quyền transfer-request.view. Dòng TO cùng nguyên liệu, cùng kho đi, cùng kho đến, lần nạp có ngày chốt ≥ ngày tạo đề nghị, số TO chưa gắn đề nghị MATCHED nào khác (BR-65). Chỉ GỢI Ý: người dùng xác nhận bằng PUT /transfer-requests/:id/status. Đề nghị ngoài phạm vi (bên cho và bên nhận đều không thuộc nhà máy gán) → 403, không 404.',
  })
  @ApiEnvelope(200, 'Danh sách dòng TO ứng viên, ngày chốt mới trước (có thể rỗng)', MatchCandidateView)
  @ApiError(403, 'Thiếu quyền transfer-request.view, hoặc đề nghị ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  async matchCandidates(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number): Promise<ApiResult<MatchCandidateLine[]>> {
    return ok(await this.listCandidates.execute({ user: toAuthUser(user), transferRequestId: id }));
  }

  @Get(':id/timeline')
  @RequirePermission('transfer-request.view')
  @ApiOperation({
    summary: 'Dòng thời gian của một đề nghị điều chuyển',
    description:
      'Quyền transfer-request.view, phạm vi BR-66: đề nghị có nhà máy cho hoặc nhà máy nhận thuộc nhà máy được gán (Q-114). Sáu bước: tạo, đồng ý, gửi ERP (mỗi lần gửi một mục), nhận số TO, đã xuất, đã nhận. Chỉ trả danh sách trường cho phép: không có địa chỉ IP, URL ERP, khóa, thân phản hồi của ERP hay cột Detail thô.',
  })
  @ApiEnvelope(200, 'Dòng thời gian', TransferRequestTimelineView)
  @ApiError(403, 'Thiếu quyền transfer-request.view, hoặc đề nghị ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  async timeline(@CurrentUser() user: SessionUser, @Param('id', ParseIntPipe) id: number): Promise<ApiResult<TransferRequestTimeline>> {
    return ok(await this.getTimeline.execute({ user: toAuthUser(user), transferRequestId: id }));
  }

  @Post(':id/approve')
  @RequirePermission('transfer-request.status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Đồng ý đề nghị điều chuyển để tạo TO trên ERP giả lập',
    description:
      'Quyền transfer-request.status (ADMIN, PLANNER) và phạm vi mọi nhà máy (BR-67). Chỉ đề nghị SENT. Gọi API ghi của ERP giả lập MOCK_SV ngoài transaction, chống trùng theo mã đề nghị; thành công thì đề nghị thành MATCHED và có ngay dòng TO "Chưa xuất". ERP lỗi: đề nghị giữ SENT, nhật ký ghi FAILURE, bấm lại an toàn (BR-68). Mã 424: ERP_NOT_CONFIGURED, ERP_UNREACHABLE, ERP_TIMEOUT, ERP_AUTH_REJECTED, ERP_GATEWAY_AUTH_REJECTED, ERP_BAD_RESPONSE, ERP_REJECTED.',
  })
  @ApiEnvelope(200, 'Đề nghị MATCHED kèm số TO, idempotentReplay', ApprovedTransferRequestView)
  @ApiError(400, 'Ngày xuất dự kiến trống, sai dạng hoặc trước hôm nay', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.status hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  @ApiError(409, 'Đề nghị không còn ở trạng thái SENT; details có số TO nếu đã tạo', 'CONFLICT')
  @ApiError(424, 'ERP không dùng được hoặc từ chối; đề nghị vẫn SENT', 'ERP_UNREACHABLE')
  async approve(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ApproveTransferRequestDto,
    @Req() req: Request,
  ): Promise<ApiResult<ApprovedTransferRequest>> {
    const approved = await this.approveRequest.execute({ user, ipAddress: clientIp(req), transferRequestId: id, body: { ...body } });
    return ok(approved, `Đã tạo TO ${approved.matchedTransferNumber}`);
  }

  @Put(':id/status')
  @RequirePermission('transfer-request.status')
  @ApiOperation({
    summary: 'Đổi trạng thái đề nghị điều chuyển',
    description:
      'Quyền transfer-request.status (ADMIN, PLANNER) và phạm vi mọi nhà máy. Chỉ đề nghị SENT đổi được (BR-63): sang MATCHED (bắt buộc transferNumber), EXPIRED hoặc CANCELLED (đổi tay, không tự hết hạn). MATCHED, EXPIRED, CANCELLED là trạng thái cuối → 409; số TO đã gắn với đề nghị MATCHED khác → 409 (BR-65). Hủy hoặc Hết hạn đề nghị đã từng gửi ERP: tra ERP trước (Q-108), ERP có TO → đồng bộ MATCHED và trả 409 kèm số TO, không tra được → 424. Ghi nhật ký giá trị cũ và mới.',
  })
  @ApiEnvelope(200, 'Đề nghị sau khi đổi', TransferRequestView)
  @ApiError(400, 'Trạng thái đích sai, thiếu số TO khi MATCHED, hoặc có số TO với trạng thái khác', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.status hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  @ApiError(409, 'Đề nghị đã ở trạng thái cuối, số TO đã gắn với đề nghị MATCHED khác, hoặc ERP đã có TO (details có số TO)', 'CONFLICT')
  @ApiError(424, 'Đề nghị đã từng gửi ERP nhưng không tra được ERP; đề nghị vẫn SENT', 'ERP_UNREACHABLE')
  async status(
    @CurrentUser() user: SessionUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() body: ChangeTransferStatusDto,
    @Req() req: Request,
  ): Promise<ApiResult<TransferRequestRecord>> {
    const changed = await this.changeStatus.execute({ user, ipAddress: clientIp(req), transferRequestId: id, body: { ...body } });
    return ok(changed, 'Đã đổi trạng thái');
  }
}
