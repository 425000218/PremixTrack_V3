// DTO của B3 (lấy bộ 5 file ngày chốt từ ERP giả lập). Client chỉ gửi NGÀY (và checksums của bản xem trước): không có trường URL,
// host hay đường dẫn nào (chống SSRF, AC-SUP-04.10). Định dạng ngày kiểm sâu ở domain/erpExports.ts.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional, IsString, Matches } from 'class-validator';

export class ErpPreviewBody {
  @ApiProperty({ example: '2026-11-17', description: 'Ngày xuất của ERP (D), YYYY-MM-DD, không ở tương lai. Ngày chốt C = D − 1 (BR-15e)' })
  @IsString({ message: 'date phải là chuỗi YYYY-MM-DD' })
  date!: string;

  @ApiPropertyOptional({ example: 'erp-mock', description: 'Mã nguồn ERP trong danh sách cấu hình (GET /imports/erp/status); bỏ trống = nguồn mặc định. Server tra URL và khóa theo mã, client không gửi URL' })
  @IsOptional()
  @IsString({ message: 'sourceId phải là chuỗi' })
  @Matches(/^[a-z0-9_-]{1,32}$/, { message: 'sourceId sai dạng' })
  sourceId?: string;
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

export class ErpSourceStatusView {
  @ApiProperty({ example: 'default' }) id!: string;
  @ApiProperty({ example: 'ERP mock' }) label!: string;
  @ApiProperty({ type: String, nullable: true, description: 'host:cổng; không lộ đường dẫn hay khóa' }) host!: string | null;
  @ApiProperty({ description: 'GET /health của nguồn có trả lời không (timeout ngắn)' }) reachable!: boolean;
}

export class ErpStatusView {
  @ApiProperty() configured!: boolean;
  @ApiProperty({ type: String, nullable: true, description: 'Mã nguồn mặc định (nguồn đầu danh sách); null khi chưa cấu hình' }) defaultSourceId!: string | null;
  @ApiProperty({ type: [ErpSourceStatusView] }) sources!: ErpSourceStatusView[];
}
