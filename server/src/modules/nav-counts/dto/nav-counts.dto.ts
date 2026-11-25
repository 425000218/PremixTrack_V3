// DTO phản hồi của GET /nav-counts (B7). Chỉ đọc, không có DTO nhận vào.
import { ApiProperty } from '@nestjs/swagger';

export class NavCountsView {
  @ApiProperty({ type: Number, nullable: true, description: 'Số cặp Nguy cấp ở ngày chốt mới nhất (mục Vị thế); null khi thiếu position.view hoặc chưa nạp ngày chốt nào' })
  positionCritical: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Số đề nghị điều chuyển SENT (mục Điều chuyển); null khi thiếu transfer.view hoặc transfer-request.view' })
  transfersSent: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Số đề nghị mua SENT chưa khớp PO (mục Đề nghị mua); null khi thiếu purchase-request.view' })
  purchaseRequestsSent: number | null;
}
