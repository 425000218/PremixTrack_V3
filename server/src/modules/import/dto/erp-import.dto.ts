// DTO của B3 (lấy bộ 5 file ngày chốt từ ERP giả lập). Client chỉ gửi NGÀY (và checksums của bản xem trước): không có trường URL,
// host hay đường dẫn nào (chống SSRF, AC-SUP-04.10). Định dạng ngày kiểm sâu ở domain/erpExports.ts.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

export class ErpPreviewBody {
  @ApiProperty({ example: '2026-11-17', description: 'Ngày xuất của ERP (D), YYYY-MM-DD, không ở tương lai. Ngày chốt C = D − 1 (BR-15e)' })
  @IsString({ message: 'date phải là chuỗi YYYY-MM-DD' })
  date!: string;
}

export class ErpImportBody extends ErpPreviewBody {
  @ApiPropertyOptional({ type: Boolean, description: 'BR-38: bắt buộc true khi nạp bù; thiếu → 409' })
  @IsOptional()
  @IsBoolean({ message: 'confirmBackfill phải là true hoặc false' })
  confirmBackfill?: boolean;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { ON_HAND: '<sha256>', MOVEMENT: '<sha256>' },
    description: 'SHA-256 từng loại file lấy từ phần `erp.files` của bản xem trước; lệch với bộ vừa tải → 409 (Q-094)',
  })
  @IsObject({ message: 'checksums phải là đối tượng loại → SHA-256' })
  checksums!: Record<string, string>;
}

export class ErpStatusView {
  @ApiProperty() configured!: boolean;
  @ApiProperty({ type: Boolean, nullable: true, description: 'null khi chưa cấu hình (không gọi ra ngoài)' }) reachable!: boolean | null;
  @ApiProperty({ type: String, nullable: true, description: 'host:cổng của ERP; không lộ đường dẫn hay khóa API' }) host!: string | null;
}
