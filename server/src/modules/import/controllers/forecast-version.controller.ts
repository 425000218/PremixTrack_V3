// Lớp 1: /api/v1/imports/forecast/versions, /selections, /selection — file chốt dự báo (F03b, US-SUP-11; BR-55 → BR-57).
// Chỉ nhận tham số, gọi service, trả gói phản hồi. Quyền ở Guard: import.view (xem), import.run (chọn, cần phạm vi ALL ở service).
import { Body, Controller, Get, HttpCode, HttpStatus, Inject, Put, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { ok, paginated, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError, ApiListEnvelope } from '../../../common/http/swagger.js';
import { toPageRequest } from '../../../common/pagination/pagination.js';
import { clientIp, CurrentUser, RequirePermission } from '../../auth/guards/auth.decorators.js';
import type { SessionUser } from '../../auth/ports.js';
import {
  ForecastSelectionView,
  ForecastVersionView,
  ListForecastSelectionsQueryDto,
  ListForecastVersionsQueryDto,
  SelectForecastFinalDto,
} from '../dto/forecast-selection.dto.js';
import type { ForecastSelectionRow } from '../ports.js';
import {
  ListForecastSelectionsService,
  ListForecastVersionsService,
  SelectForecastFinalService,
  type ForecastVersionView as ForecastVersionResult,
} from '../services/forecast-version.services.js';

@ApiTags('Nạp dữ liệu')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu quyền (import.view để xem, import.run để chọn) hoặc vai trò không có phạm vi tất cả nhà máy', 'FORBIDDEN')
@Controller('imports/forecast')
export class ForecastVersionController {
  constructor(
    @Inject(ListForecastVersionsService) private readonly listVersions: ListForecastVersionsService,
    @Inject(ListForecastSelectionsService) private readonly listSelections: ListForecastSelectionsService,
    @Inject(SelectForecastFinalService) private readonly selectFinal: SelectForecastFinalService,
  ) {}

  @Get('versions')
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Các file dự báo đã nạp theo (tháng, nhà máy, ngày bản) và file đang dùng',
    description:
      'Quyền import.view. Mỗi dòng là một version của một nhà máy trong một tháng: số cặp, tổng kg, file nạp, kèm usage = SELECTED / DEFAULT / null ' +
      '(file đang dùng tại ngày chốt mới nhất của tháng ấy, tính bằng hàm chọn dự báo của vị thế, BR-55) và selectable. ' +
      'Lọc tháng, nhà máy; tìm tên file, nhà máy; sắp xếp; phân trang (all / 50 / 20 / 10).',
  })
  @ApiListEnvelope(200, 'Các version của trang + meta phân trang', ForecastVersionView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  async versions(@Query() query: ListForecastVersionsQueryDto): Promise<ApiResult<ForecastVersionResult[]>> {
    const { items, meta } = await this.listVersions.execute({ page: toPageRequest(query), month: query.month, factoryId: query.factoryId });
    return paginated(items, meta);
  }

  @Get('selections')
  @RequirePermission('import.view')
  @ApiOperation({
    summary: 'Lịch sử chọn file chốt dự báo',
    description: 'Quyền import.view. Bảng chỉ thêm dòng (BR-57): dòng versionDate = null là "về mặc định". Mặc định mới nhất trước; lọc tháng, nhà máy; tìm; sắp xếp; phân trang.',
  })
  @ApiListEnvelope(200, 'Các dòng chọn của trang + meta phân trang', ForecastSelectionView)
  @ApiError(400, 'Tham số không hợp lệ', 'VALIDATION_ERROR')
  async selections(@Query() query: ListForecastSelectionsQueryDto): Promise<ApiResult<ForecastSelectionRow[]>> {
    const { items, meta } = await this.listSelections.execute({ page: toPageRequest(query), month: query.month, factoryId: query.factoryId });
    return paginated(items, meta);
  }

  @Put('selection')
  @HttpCode(HttpStatus.OK)
  @RequirePermission('import.run')
  @ApiOperation({
    summary: 'Chọn file chốt dự báo của (tháng, nhà máy), hoặc về mặc định',
    description:
      'Quyền import.run và phạm vi tất cả nhà máy. Thêm MỘT dòng chọn (không sửa dòng cũ), ghi nhật ký forecast.select / forecast.reset (cũ/mới, BR-53) ' +
      'trong một transaction. versionDate = null là về mặc định. Chỉ chọn tháng của ngày chốt mới nhất và tháng sau (Q-070); ngày hiệu lực mặc định = ngày chốt ' +
      'mới nhất, không sau ngày chốt mới nhất, không sớm hơn lần chọn trước (BR-57); file có ngày bản sau ngày chốt mới nhất chưa dùng được (Q-074).',
  })
  @ApiEnvelope(200, 'Dòng chọn vừa thêm', ForecastSelectionView)
  @ApiError(400, 'Dữ liệu sai (tháng không được chọn, ngày hiệu lực ngoài khoảng)', 'VALIDATION_ERROR')
  @ApiError(404, 'Không có nhà máy hoặc không có file dự báo ngày đó của nhà máy trong tháng', 'NOT_FOUND')
  @ApiError(409, 'Về mặc định khi đang mặc định, hoặc file có ngày bản sau ngày chốt mới nhất', 'CONFLICT')
  async select(@CurrentUser() user: SessionUser, @Body() body: SelectForecastFinalDto, @Req() req: Request): Promise<ApiResult<ForecastSelectionRow>> {
    const selection = await this.selectFinal.execute({ user, ipAddress: clientIp(req), body });
    return ok(selection, body.versionDate === null ? 'Đã đưa dự báo về mặc định' : 'Đã chọn file chốt dự báo');
  }
}
