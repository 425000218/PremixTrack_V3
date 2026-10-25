// Lớp 1: /api/v1/data-freshness — cho thanh "dữ liệu cũ" (BR-48) trên Bảng điều khiển và bảng Vị thế. Chỉ nhận request,
// gọi service, trả gói phản hồi. Quyền: dashboard.view hoặc position.view (hai màn hình hiển thị thanh này).
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { ApiEnvelope, ApiError } from '../../../common/http/swagger.js';
import { RequireAnyPermission } from '../../auth/guards/auth.decorators.js';
import { DataFreshnessView } from '../dto/data-freshness.dto.js';
import { GetDataFreshnessService, type DataFreshnessView as DataFreshnessModel } from '../services/get-data-freshness.service.js';

@ApiTags('Dữ liệu cũ (BR-48)')
@ApiBearerAuth()
@ApiError(401, 'Chưa đăng nhập hoặc phiên không còn hiệu lực', 'UNAUTHORIZED')
@ApiError(403, 'Thiếu cả dashboard.view lẫn position.view', 'FORBIDDEN')
@Controller('data-freshness')
export class DataFreshnessController {
  constructor(@Inject(GetDataFreshnessService) private readonly getFreshness: GetDataFreshnessService) {}

  @Get()
  @RequireAnyPermission('dashboard.view', 'position.view')
  @ApiOperation({
    summary: 'Dữ liệu có cũ không (BR-48)',
    description:
      'Quyền dashboard.view hoặc position.view. isStale = hôm nay (APP_TIMEZONE) − ngày chốt mới nhất của bộ 5 file > cfg_System.StaleDataDays. Chưa nạp lần nào: hasData = false, isStale = false. Chỉ hiển thị, không đổi mức tồn kho (BR-10).',
  })
  @ApiEnvelope(200, 'Tình trạng dữ liệu', DataFreshnessView)
  async get(): Promise<ApiResult<DataFreshnessModel>> {
    return ok(await this.getFreshness.execute());
  }
}
