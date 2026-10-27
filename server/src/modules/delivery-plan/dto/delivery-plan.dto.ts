// DTO của /delivery-plans (F07; GV-05 class-validator, GV-12 Swagger).
// DTO chỉ kiểm dạng dữ liệu; quy tắc (Thứ 2, tấn > 0 tối đa 3 số lẻ, trùng PO cùng ngày...) service kiểm bằng domain/planRules.ts, nên lỗi theo trường
// có đường dẫn lines[i].planned[d] và thông báo tiếng Việt thống nhất. Body PUT dùng @Allow() để pipe (whitelist) cho qua, domain báo lỗi từng trường.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { Allow, IsDateString, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

const dateMessage = (field: string) => ({ message: `${field} phải là ngày YYYY-MM-DD` });

export class GetPlanWeekQueryDto {
  @ApiPropertyOptional({ format: 'date', description: 'Thứ 2 của tuần, YYYY-MM-DD; bỏ trống = tuần chứa hôm nay. Không phải Thứ 2 → 400' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('weekStart'))
  weekStart?: string;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Id nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;

  @ApiPropertyOptional({ description: 'Id nhà cung cấp (chỉ lọc hiển thị; khi lưu, lưới gửi lên phải đủ mọi dòng của phạm vi lưu)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  supplierId?: number;

  @ApiPropertyOptional({ description: 'Tìm theo mã, tên nhà máy, nguyên liệu, nhà cung cấp, số PO, ghi chú (chỉ lọc hiển thị)' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class PoOptionsQueryDto {
  @ApiProperty({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @Type(() => Number)
  @IsInt({ message: 'factoryId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'factoryId bắt buộc, số nguyên dương' })
  factoryId: number;

  @ApiProperty({ description: 'Id nguyên liệu' })
  @Type(() => Number)
  @IsInt({ message: 'materialId bắt buộc, số nguyên dương' })
  @Min(1, { message: 'materialId bắt buộc, số nguyên dương' })
  materialId: number;
}

/** Một dòng của PUT /delivery-plans (chỉ để mô tả Swagger; kiểm thật ở domain parseSaveBody). */
export class PlanLineDto {
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty() supplierId: number;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 30, description: 'Số PO; bỏ trống = dòng không PO (BR-26a: được trùng ngày)' }) poNumber?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true, maxLength: 250 }) note?: string | null;
  @ApiProperty({ type: [Number], nullable: true, description: '7 ô Thứ 2 → CN, tấn > 0 tối đa 3 số lẻ (BR-26c), ô trống là null; cần ít nhất một ô có lượng' })
  planned: (number | null)[];
}

export class SavePlanWeekDto {
  @ApiProperty({ format: 'date', description: 'Thứ 2 của tuần (BR-26c)' })
  @Allow()
  weekStart: string;

  @ApiPropertyOptional({ description: 'Phạm vi lưu theo nhà máy: dòng lưới ngoài nhà máy này → 400. Bỏ trống = mọi nhà máy được phép' })
  @Allow()
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Phạm vi lưu theo nguyên liệu: dòng lưới ngoài nguyên liệu này → 400' })
  @Allow()
  materialId?: number;

  @ApiProperty({
    type: [PlanLineDto],
    description:
      'TOÀN BỘ dòng của phạm vi lưu (có thể rỗng). Dòng cũ trong phạm vi mà không còn trong lưới bị xóa; dòng giữ nguyên không bị ghi lại. Một dòng lỗi → không ghi dòng nào',
  })
  @Allow()
  lines: unknown[];

  @ApiPropertyOptional({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'Mốc lastUpdatedAt của lần GET lúc tải lưới (gửi lại nguyên giá trị; null nếu tuần chưa có dòng). Lệch với CSDL → 409, không ghi gì (Q-003 b)',
  })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'lastUpdatedAt phải là thời điểm ISO 8601' })
  lastUpdatedAt?: string | null;
}

/** Một dòng lưới trả ra API (tấn, BR-33). */
export class DeliveryPlanLineView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() supplierId: number;
  @ApiProperty() supplierCode: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ type: String, nullable: true }) poNumber: string | null;
  @ApiProperty({ type: String, nullable: true }) note: string | null;
  @ApiProperty({ type: [Number], nullable: true, description: 'Tấn theo 7 ngày Thứ 2 → CN; null = ô trống' }) planned: (number | null)[];
  @ApiProperty({ type: [Number], description: 'Đã nhận (tấn) ở ngày nhận thực tế (BR-26b)' }) received: number[];
  @ApiProperty({ type: [Number], description: 'Còn thiếu = kế hoạch − đã nhận (tấn); âm = giao dư' }) short: number[];
  @ApiProperty() plannedTotal: number;
  @ApiProperty() receivedTotal: number;
  @ApiProperty() shortTotal: number;
}

export class DeliveryPlanWeekView {
  @ApiProperty({ format: 'date' }) weekStart: string;
  @ApiProperty({ type: [String], description: '7 ngày Thứ 2 → CN' }) days: string[];
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Mốc chống ghi đè lưới: gửi lại nguyên giá trị khi PUT' }) lastUpdatedAt: string | null;
  @ApiProperty({ type: [DeliveryPlanLineView] }) lines: DeliveryPlanLineView[];
}

export class PlanWarningView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() poNumber: string;
  @ApiProperty({ format: 'date', description: 'Ngày chốt của bản PO Pending mới nhất' }) snapshotDate: string;
  @ApiProperty({ description: 'Tổng kế hoạch (tấn) của PO từ sau ngày chốt' }) plannedAfter: number;
  @ApiProperty({ description: 'PO còn lại (tấn) ở bản PO Pending mới nhất' }) remaining: number;
}

export class SavePlanWeekView {
  @ApiProperty({ format: 'date' }) weekStart: string;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Mốc mới cho lần lưu kế tiếp' }) lastUpdatedAt: string | null;
  @ApiProperty({ description: 'Số dòng ngày đã thêm, sửa, xóa' }) changedCells: number;
  @ApiProperty({ type: [PlanWarningView], description: 'Vượt PO còn lại (BR-26d): chỉ cảnh báo, kế hoạch vẫn được lưu' }) warnings: PlanWarningView[];
}

export class PoOptionView {
  @ApiProperty() poNumber: string;
  @ApiProperty({ type: String, nullable: true }) docType: string | null;
  @ApiProperty() supplierId: number;
  @ApiProperty() supplierCode: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ description: 'PO còn lại (tấn)' }) remaining: number;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày tạo PO, xếp FIFO theo ngày này' }) createdDate: string | null;
}
