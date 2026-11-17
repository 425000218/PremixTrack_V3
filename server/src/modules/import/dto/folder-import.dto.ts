// DTO của B2 (nạp từ thư mục ngày ở máy chủ). Client chỉ gửi NGÀY (và checksums của bản xem trước): không có trường đường dẫn hay tên thư mục;
// server tự dựng `<ddmmyy>` (chống path traversal, AC-SUP-04.18). Định dạng ngày kiểm sâu ở domain.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional, IsString } from 'class-validator';

export class FolderPreviewBody {
  @ApiProperty({ example: '2026-11-17', description: 'Ngày xuất D (YYYY-MM-DD, không ở tương lai); server đọc thư mục ddmmyy tương ứng dưới gốc nạp' })
  @IsString({ message: 'date phải là chuỗi YYYY-MM-DD' })
  date!: string;
}

export class FolderImportBody extends FolderPreviewBody {
  @ApiPropertyOptional({ type: Boolean, description: 'BR-38: bắt buộc true khi nạp bù; thiếu → 409' })
  @IsOptional()
  @IsBoolean({ message: 'confirmBackfill phải là true hoặc false' })
  confirmBackfill?: boolean;

  @ApiProperty({
    type: 'object',
    additionalProperties: { type: 'string' },
    example: { ONHAND: '<sha256>', MOVEMENT: '<sha256>' },
    description: 'SHA-256 từng loại (ONHAND, MOVEMENT, PO_PENDING, POR, TRANSFER) lấy từ `folder.files` của bản xem trước; lệch → 409',
  })
  @IsObject({ message: 'checksums phải là đối tượng loại → SHA-256' })
  checksums!: Record<string, string>;
}

export class FolderDateView {
  @ApiProperty({ example: '2026-11-17' }) date!: string;
  @ApiProperty({ example: '171126' }) folder!: string;
  @ApiProperty({ description: 'Số file .xlsx nhận diện được loại' }) fileCount!: number;
}
