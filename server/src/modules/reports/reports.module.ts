// Module Báo cáo (F10, Gói module M15): năm báo cáo chỉ đọc R1 → R5, quyền `report.view`, phạm vi nhà máy BR-75.
// Bước B1 chỉ có khung dùng chung: domain kỳ báo cáo (reportPeriod), nhóm "Khác" (topSeries), khối chart (reportChart),
// DTO query chung, kiểm khoảng ngày (Q-128) và phạm vi (G5). CHƯA có đường dẫn nào: mỗi báo cáo (B2 → B6) thêm controller,
// service, repository của mình và đăng ký ở đây. Không module nào import `reports` (giữ DAG không vòng, M15 mục 10).
import { Module, type Provider } from '@nestjs/common';

export const REPORT_SERVICES: Provider[] = [];
export const REPORT_CONTROLLERS = [];

@Module({
  controllers: REPORT_CONTROLLERS,
  providers: [...REPORT_SERVICES],
})
export class ReportsModule {}
