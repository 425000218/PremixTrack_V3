// Lớp 1: GET /api/v1/health — không cần đăng nhập (dùng cho giám sát, kiểm triển khai).
import { Controller, Get, Inject } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ok, type ApiResult } from '../../../common/http/api-response.js';
import { Public } from '../../auth/guards/auth.decorators.js';
import { GetHealthService, type HealthReport } from '../services/get-health.service.js';

@ApiTags('Hệ thống')
@Controller('health')
export class HealthController {
  constructor(@Inject(GetHealthService) private readonly getHealth: GetHealthService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Kiểm tra ứng dụng và kết nối CSDL' })
  @ApiOkResponse({ description: 'Luôn 200 khi ứng dụng chạy; data.database.status = UP | DOWN | NOT_RUN' })
  async check(): Promise<ApiResult<HealthReport>> {
    const report = await this.getHealth.execute();
    return ok(report, report.status === 'UP' ? 'Hệ thống hoạt động bình thường' : 'Ứng dụng chạy, CSDL chưa sẵn sàng');
  }
}
