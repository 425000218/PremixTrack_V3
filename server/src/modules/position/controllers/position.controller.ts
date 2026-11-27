// Lớp 1: /api/v1/position — bảng vị thế, chi tiết cặp, ngày chốt (F04a). Chỉ nhận request, gọi service, trả gói phản hồi.
// Không SQL, không công thức. Quyền position.view kiểm ở Guard; phạm vi nhà máy (G5) kiểm ở service.
import { Controller, Get, HttpStatus, Inject, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProduces, ApiResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import { toAuthUser, type SessionUser } from '../../auth/ports.js';
import { ExportPositionQueryDto, ListPositionQueryDto, PositionDetailQueryDto, PositionDetailView, PositionListRowView, PositionSummaryView } from '../dto/position.dto.js';
import { ExportPositionService, XLSX_CONTENT_TYPE } from '../services/export-position.service.js';
import { GetPositionDetailService, type PositionDetail } from '../services/get-position-detail.service.js';
import { ListPositionService } from '../services/list-position.service.js';
import { ListSnapshotDatesService } from '../services/list-snapshot-dates.service.js';
import { SummarizePositionService } from '../services/summarize-position.service.js';
import type { PositionSummary } from '../domain/positionSummary.js';
import type { PositionRow } from '../services/position-row.js';

@ApiTags('Vị thế tồn kho')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@Controller('position')
export class PositionController {
  constructor(
    @Inject(ListPositionService) private readonly listPosition: ListPositionService,
    @Inject(GetPositionDetailService) private readonly getDetail: GetPositionDetailService,
    @Inject(ListSnapshotDatesService) private readonly listDates: ListSnapshotDatesService,
    @Inject(ExportPositionService) private readonly exportPosition: ExportPositionService,
    @Inject(SummarizePositionService) private readonly summarizePosition: SummarizePositionService,
  ) {}

  @Get()
  @RequirePermission('position.view')
  @ApiOperation({
    summary: 'Bảng vị thế: mỗi cặp (nhà máy, NL) đang theo dõi một dòng',
    description:
      'Quyền position.view. Ngày chốt mặc định là ngày mới nhất đã nạp. Mọi đại lượng tính một lần ở domain (DOI, mức, ngày hết hàng); lọc nhà máy, Category, Nhóm, mức, cờ; tìm mã và tên NL; sắp xếp; phân trang (all / 50 / 20 / 10) làm SAU khi tính. FACTORY chỉ thấy nhà máy được gán.',
  })
  @ApiListEnvelope(200, 'Dòng vị thế của trang + meta phân trang', PositionListRowView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền position.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Ngày chốt chưa nạp (hoặc chưa nạp lần nào)', 'NOT_FOUND')
  async list(@CurrentUser() user: SessionUser, @Query() query: ListPositionQueryDto): Promise<ApiResult<PositionRow[]>> {
    const { items, meta } = await this.listPosition.execute({
      user: toAuthUser(user),
      page: toPageRequest(query),
      snapshotDate: query.snapshotDate,
      factoryId: query.factoryId,
      category: query.category,
      materialGroup: query.materialGroup,
      level: query.level,
      flag: query.flag,
    });
    return paginated(items, meta);
  }

  @Get('export')
  @RequirePermission('position.view')
  @ApiOperation({
    summary: 'Xuất Excel bảng vị thế đang lọc (US-POS-03)',
    description:
      'Quyền position.view (Q-078: xuất phần đang xem dùng quyền xem). Cùng tham số lọc, tìm, sắp xếp như GET /position nhưng trả MỌI dòng khớp (bỏ qua page, pageSize), tối đa 5000 dòng. Trả file .xlsx (không bọc gói JSON): hàng 1 ngày chốt + thời điểm xuất, hàng 2 tiêu đề theo lang, số là ô số, ngày là ô ngày, mức và cờ ghi chữ theo lang, ô chữ bắt đầu = + - @ ghi dạng chữ. FACTORY chỉ nhà máy được gán. Chỉ đọc, không ghi nhật ký.',
  })
  @ApiProduces(XLSX_CONTENT_TYPE)
  @ApiResponse({ status: 200, description: 'File vi-the-<yyyyMMdd của ngày chốt>.xlsx (Content-Disposition: attachment)', content: { [XLSX_CONTENT_TYPE]: { schema: { type: 'string', format: 'binary' } } } })
  @ApiError(400, 'Tham số không hợp lệ, hoặc quá 5000 dòng', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền position.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Ngày chốt chưa nạp (hoặc chưa nạp lần nào)', 'NOT_FOUND')
  async export(@CurrentUser() user: SessionUser, @Query() query: ExportPositionQueryDto, @Res() res: Response): Promise<void> {
    const file = await this.exportPosition.execute({
      user: toAuthUser(user),
      snapshotDate: query.snapshotDate,
      factoryId: query.factoryId,
      category: query.category,
      materialGroup: query.materialGroup,
      level: query.level,
      flag: query.flag,
      search: query.search?.trim() || undefined,
      sort: query.sort,
      order: query.sort ? (query.order ?? 'asc') : 'asc',
      columns: query.columns ?? [],
      lang: query.lang ?? 'vi',
    });
    res.setHeader('Content-Type', XLSX_CONTENT_TYPE);
    res.setHeader('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.setHeader('Content-Length', String(file.content.length));
    res.status(HttpStatus.OK).send(file.content);
  }

  @Get('summary')
  @RequirePermission('position.view')
  @ApiOperation({
    summary: 'Hàng tổng của bảng vị thế đang lọc (AC-POS-01.69 → .70)',
    description:
      'Quyền position.view. Cùng tham số lọc, tìm như GET /position (bỏ qua trang, sắp xếp); tính trên MỌI dòng khớp: tổng các cột kg, Ngưỡng % gộp và nhịp chuẩn (BR-37), DOI và ngày được bảo vệ gộp, mốc đặt hàng sớm nhất. FACTORY chỉ nhà máy được gán.',
  })
  @ApiEnvelope(200, 'Hàng tổng', PositionSummaryView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền position.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Ngày chốt chưa nạp (hoặc chưa nạp lần nào)', 'NOT_FOUND')
  async summary(@CurrentUser() user: SessionUser, @Query() query: ListPositionQueryDto): Promise<ApiResult<PositionSummary & { snapshotDate: string }>> {
    return ok(
      await this.summarizePosition.execute({
        user: toAuthUser(user),
        page: toPageRequest(query),
        snapshotDate: query.snapshotDate,
        factoryId: query.factoryId,
        category: query.category,
        materialGroup: query.materialGroup,
        level: query.level,
        flag: query.flag,
      }),
    );
  }

  @Get('detail')
  @RequirePermission('position.view')
  @ApiOperation({
    summary: 'Chi tiết một cặp (nhà máy, NL)',
    description:
      'Quyền position.view. Thành phần tính, ngưỡng đang áp dụng, dòng PO (FIFO, tuổi, trễ hạn nhận), TO đi đường, lệnh khóa, phiếu nhận sau ngày chốt. Dự phóng 28 ngày chưa có (bước 13).',
  })
  @ApiEnvelope(200, 'Chi tiết cặp', PositionDetailView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  @ApiError(403, 'Thiếu quyền position.view, hoặc nhà máy ngoài phạm vi được giao', 'FORBIDDEN')
  @ApiError(404, 'Ngày chốt chưa nạp, hoặc cặp không có / không được theo dõi', 'NOT_FOUND')
  async detail(@CurrentUser() user: SessionUser, @Query() query: PositionDetailQueryDto): Promise<ApiResult<PositionDetail>> {
    return ok(await this.getDetail.execute({ user: toAuthUser(user), ...query }));
  }

  @Get('snapshot-dates')
  @ApiOperation({
    summary: 'Các ngày chốt đã nạp On Hand, mới nhất trước',
    description: 'Mọi người đã đăng nhập; không lộ số liệu của nhà máy nào.',
  })
  @ApiResponse({
    status: 200,
    description: 'Danh sách ngày YYYY-MM-DD, mới nhất trước',
    schema: {
      type: 'object',
      required: ['success', 'message', 'data'],
      properties: {
        success: { type: 'boolean', example: true },
        message: { type: 'string' },
        data: { type: 'array', items: { type: 'string', format: 'date' } },
      },
    },
  })
  async snapshotDates(): Promise<ApiResult<string[]>> {
    return ok(await this.listDates.execute());
  }
}
