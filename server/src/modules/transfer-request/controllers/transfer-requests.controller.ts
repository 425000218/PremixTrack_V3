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
  ChangeTransferStatusDto,
  CreateTransferRequestDto,
  ExportTransferRequestsDto,
  ListSourcesQueryDto,
  ListTransferRequestsQueryDto,
  MatchCandidateView,
  TransferRequestView,
  TransferSourceView,
} from '../dto/transfer-request.dto.js';
import type { MatchCandidateLine, TransferRequestRecord } from '../ports.js';
import { ChangeTransferRequestStatusService } from '../services/change-transfer-request-status.service.js';
import { CreateTransferRequestService } from '../services/create-transfer-request.service.js';
import { ExportTransferRequestsService, XLSX_CONTENT_TYPE } from '../services/export-transfer-requests.service.js';
import { ListMatchCandidatesService } from '../services/list-match-candidates.service.js';
import { ListTransferRequestsService } from '../services/list-transfer-requests.service.js';
import { ListTransferSourcesService, type TransferSourceRow } from '../services/list-transfer-sources.service.js';

@ApiTags('Đề nghị điều chuyển')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('transfer-requests')
export class TransferRequestsController {
  constructor(
    @Inject(ListTransferSourcesService) private readonly listSources: ListTransferSourcesService,
    @Inject(ListTransferRequestsService) private readonly listRequests: ListTransferRequestsService,
    @Inject(CreateTransferRequestService) private readonly createRequest: CreateTransferRequestService,
    @Inject(ListMatchCandidatesService) private readonly listCandidates: ListMatchCandidatesService,
    @Inject(ChangeTransferRequestStatusService) private readonly changeStatus: ChangeTransferRequestStatusService,
    @Inject(ExportTransferRequestsService) private readonly exportRequests: ExportTransferRequestsService,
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
      'Quyền transfer-request.view (ADMIN, PLANNER, FACTORY, VIEWER). Phạm vi ASSIGNED chỉ thấy đề nghị có nhà máy cho hoặc nhà máy nhận thuộc nhà máy gán (BR-66). Lọc trạng thái, nhà máy cho, nhà máy nhận, nhà máy (cho hoặc nhận), nguyên liệu, khoảng ngày tạo; tìm mã đề nghị, số TO, mã NL, tên NL; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Đề nghị của trang + meta phân trang', TransferRequestView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.view, hoặc factoryId ngoài phạm vi được giao', 'FORBIDDEN')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListTransferRequestsQueryDto): Promise<ApiResult<TransferRequestRecord[]>> {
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

  @Put(':id/status')
  @RequirePermission('transfer-request.status')
  @ApiOperation({
    summary: 'Đổi trạng thái đề nghị điều chuyển',
    description:
      'Quyền transfer-request.status (ADMIN, PLANNER) và phạm vi mọi nhà máy. Chỉ đề nghị SENT đổi được (BR-63): sang MATCHED (bắt buộc transferNumber), EXPIRED hoặc CANCELLED (đổi tay, không tự hết hạn). MATCHED, EXPIRED, CANCELLED là trạng thái cuối → 409; số TO đã gắn với đề nghị MATCHED khác → 409 (BR-65). Ghi nhật ký giá trị cũ và mới.',
  })
  @ApiEnvelope(200, 'Đề nghị sau khi đổi', TransferRequestView)
  @ApiError(400, 'Trạng thái đích sai, thiếu số TO khi MATCHED, hoặc có số TO với trạng thái khác', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền transfer-request.status hoặc phạm vi không phải mọi nhà máy', 'FORBIDDEN')
  @ApiError(404, 'Không có đề nghị này', 'NOT_FOUND')
  @ApiError(409, 'Đề nghị đã ở trạng thái cuối, hoặc số TO đã gắn với đề nghị MATCHED khác', 'CONFLICT')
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
