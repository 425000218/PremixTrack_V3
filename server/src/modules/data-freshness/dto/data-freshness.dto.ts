// DTO phản hồi của GET /data-freshness (BR-48). Chỉ đọc, không có DTO nhận vào.
import { ApiProperty } from '@nestjs/swagger';

export class DataFreshnessView {
  @ApiProperty({ type: String, format: 'date', description: 'Hôm nay theo APP_TIMEZONE' }) today: string;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày chốt mới nhất của bộ 5 file; null khi chưa nạp' })
  latestSnapshotDate: string | null;
  @ApiProperty({ description: 'cfg_System.StaleDataDays: số ngày chênh tối đa còn coi là mới' }) staleDataDays: number;
  @ApiProperty({ description: 'false khi chưa nạp ngày chốt nào (không báo cũ)' }) hasData: boolean;
  @ApiProperty({ type: Number, nullable: true, description: 'Hôm nay − ngày chốt mới nhất (ngày)' }) ageDays: number | null;
  @ApiProperty({ description: 'BR-48: ageDays > staleDataDays → hiện thanh cảnh báo' }) isStale: boolean;
}
