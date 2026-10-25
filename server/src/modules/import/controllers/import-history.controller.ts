// Lớp 1: GET /api/v1/imports và GET /api/v1/imports/:batch — lịch sử nạp và cảnh báo của từng lần nạp (F03b, US-SUP-08).
// Quyền import.view kiểm ở Guard. Danh sách phân trang Tất cả / 50 / 20 / 10, sắp xếp, lọc, tìm (GV-08).
import { Controller, Get, Inject, Param, ParseIntPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiResult, paginated } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { RequirePermission } from '../../auth/guards/auth.decorators.js';
import {
  GetImportBatchQueryDto,
  ImportBatchDetailView,
  ImportBatchListItemView,
  ListImportBatchesQueryDto,
} from '../dto/import-f03b.dto.js';
import type { ImportBatchListRow } from '../ports.js';
import {
  GetImportBatchService,
  ListImportBatchesService,
  type ImportBatchDetail,
} from '../services/import-history.services.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền import.view', 'FORBIDDEN')
@Controller('imports')
export class ImportHistoryController {
  constructor(
    @Inject(ListImportBatchesService) private readonly listBatches: ListImportBatchesService,
    @Inject(GetImportBatchService) private readonly getBatch: GetImportBatchService,
  ) {}

  @Get()
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Lịch sử nạp',
    description:
      'Quyền import.view. Lọc loại file, khoảng ngày chốt, người nạp; tìm tên file, người nạp; sắp xếp; phân trang (all / 50 / 20 / 10). ' +
      'Mỗi dòng kèm số cảnh báo chất lượng.',
  })
  @ApiListEnvelope(200, 'Lần nạp của trang + meta phân trang', ImportBatchListItemView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  async list(@Query() query: ListImportBatchesQueryDto): Promise<ApiResult<ImportBatchListRow[]>> {
    const { items, meta } = await this.listBatches.execute({
      page: toPageRequest(query),
      batchType: query.batchType,
      snapshotFrom: query.snapshotFrom,
      snapshotTo: query.snapshotTo,
      importedBy: query.importedBy,
    });
    return paginated(items, meta);
  }

  @Get(':batch')
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Chi tiết một lần nạp và cảnh báo của lần nạp đó',
    description: 'Quyền import.view. Cảnh báo phân trang, sắp xếp, lọc theo mã quy tắc, tìm theo chi tiết, nhà máy, nguyên liệu.',
  })
  @ApiEnvelope(200, 'Lần nạp + một trang cảnh báo (meta phân trang là của cảnh báo)', ImportBatchDetailView)
  @ApiError(404, 'Không có lần nạp với số này', 'NOT_FOUND')
  async detail(@Param('batch', ParseIntPipe) batch: number, @Query() query: GetImportBatchQueryDto): Promise<ApiResult<ImportBatchDetail>> {
    const { detail, meta } = await this.getBatch.execute({ batchId: batch, page: toPageRequest(query), ruleCode: query.ruleCode });
    return new ApiResult(detail, undefined, meta);
  }
}
