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
  @ApiProperty({ type: String, nullable: true, description: 'Tên viết tắt NCC (Q-130); null = chưa có' }) supplierShortName: string | null;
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
  @ApiProperty({ type: String, nullable: true, description: 'Tên viết tắt NCC (Q-130); null = chưa có' }) supplierShortName: string | null;
  @ApiProperty({ description: 'PO còn lại (tấn)' }) remaining: number;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày tạo PO, xếp FIFO theo ngày này' }) createdDate: string | null;
}

export class SuggestionsQueryDto {
  @ApiProperty({ format: 'date', description: 'Thứ 2 của tuần đang xem, YYYY-MM-DD. Không phải Thứ 2 → 400' })
  @IsDateString({ strict: true }, dateMessage('weekStart'))
  weekStart: string;

  @ApiPropertyOptional({ description: 'Bộ lọc nhà máy; ngoài phạm vi được giao → 403. Bỏ trống = mọi cặp trong phạm vi' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Bộ lọc nguyên liệu' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;
}

export class SuggestedPoLineView {
  @ApiProperty() poNumber: string;
  @ApiProperty({ type: Number, nullable: true }) supplierId: number | null;
  @ApiProperty({ type: String, nullable: true }) supplierCode: string | null;
  @ApiProperty({ description: 'Tấn lấy từ PO này, tối đa 3 số lẻ' }) tons: number;
}

export class SuggestedDeliveryView {
  @ApiProperty({ format: 'date', description: 'Ngày giao đề xuất (Thứ 2–7), trong tuần đang xem' }) date: string;
  @ApiProperty({ description: 'Tổng tấn của lần giao (tối đa 3 số lẻ)' }) tons: number;
  @ApiProperty({ type: [SuggestedPoLineView], description: 'Mỗi PO một dòng, theo FIFO' }) lines: SuggestedPoLineView[];
  @ApiProperty({ format: 'date', description: 'Mốc cần hàng về trước (BR-34a)' }) milestoneDate: string;
  @ApiProperty({ description: 'true: ngày giao sau mốc ("trễ so với mốc")' }) late: boolean;
  @ApiProperty({ description: 'Tồn cuối ngày trước giao (tấn)' }) stockBeforeTons: number;
  @ApiProperty({ description: 'Lượng tối thiểu cần (tấn)' }) needTons: number;
  @ApiProperty({ description: 'Tiêu hao/ngày (tấn)' }) dailyTons: number;
  @ApiProperty({ description: 'Lượng một chuyến (tấn)' }) unitTons: number;
  @ApiProperty({ enum: ['PAIR_QTY', 'PAIR_DAYS', 'BULK_DEFAULT', 'DEFAULT_DAYS'], description: 'Nguồn lượng một chuyến (BR-36a)' }) unitSource: string;
  @ApiProperty({ description: 'Số chuyến k' }) k: number;
  @ApiProperty({ description: 'Tổng PO còn lại sau lần giao (tấn)' }) poRemainingAfterTons: number;
  @ApiProperty({ description: 'Tồn cuối ngày giao sau giao (tấn)' }) stockAfterTons: number;
  @ApiProperty({ description: 'DOI sau giao, 1 chữ số lẻ' }) doiAfter: number;
}

export class SourceShortageView {
  @ApiProperty({ format: 'date', description: 'Ngày bắt đầu thiếu nguồn' }) fromDate: string;
  @ApiProperty({ description: 'Lượng thiếu (tấn)' }) tons: number;
}

export class PairSuggestionView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ type: [SuggestedDeliveryView] }) deliveries: SuggestedDeliveryView[];
  @ApiProperty({ description: 'Số lần giao đề xuất trước tuần này (không trả dòng)' }) beforeWeekCount: number;
  @ApiProperty({ type: SourceShortageView, nullable: true, description: 'Thiếu nguồn: PO còn lại không đủ (BR-36); null khi đủ' }) shortage: SourceShortageView | null;
}

export class SuggestPlanWeekView {
  @ApiProperty({ format: 'date' }) weekStart: string;
  @ApiProperty({ enum: ['OK', 'PAST_WEEK', 'NO_SNAPSHOT'], description: 'PAST_WEEK, NO_SNAPSHOT: không điền gì (AC-SUP-05.3)' }) status: string;
  @ApiProperty({ type: String, nullable: true, description: 'Thông báo khi status khác OK' }) message: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày chốt mới nhất (C)' }) snapshotDate: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'E = max(C+1, hôm nay)' }) earliestDate: string | null;
  @ApiProperty({ format: 'date', description: 'H = Chủ nhật của tuần' }) horizonDate: string;
  @ApiProperty({ type: [PairSuggestionView], description: 'Chỉ cặp có lần giao trong tuần, trước tuần hoặc thiếu nguồn' }) pairs: PairSuggestionView[];
}

/** Trường ngoài file của POST /delivery-plans/snapshots (multipart; AC-DEL-02.11). Quy tắc nhãn, Thứ 2, PNG kiểm ở service. */
export class SaveSnapshotFields {
  @ApiProperty({ example: 'VL00007', description: 'Nhãn nhóm (mã NCC, mã nhà máy, loại hàng, mã NL…): chữ, số, dấu cách, . _ -; 1 → 60 ký tự' })
  @IsString()
  @MaxLength(60)
  label!: string;

  @ApiProperty({ format: 'date', description: 'Thứ 2 của tuần trên ảnh, YYYY-MM-DD' })
  @IsDateString({ strict: true }, dateMessage('weekStart'))
  weekStart!: string;
}

export class SaveSnapshotUploadBody extends SaveSnapshotFields {
  @ApiProperty({ type: 'string', format: 'binary', description: 'Ảnh PNG (chữ ký PNG thật), tối đa 8 MB' })
  file!: unknown;
}

export class SaveSnapshotView {
  @ApiProperty({ example: '29-11-2026', description: 'Thư mục ngày lưu dd-mm-yyyy' }) folder!: string;
  @ApiProperty({ example: 'lich-giao-VL00007-20261123.png', description: 'Tên file thật; trùng thì thêm -2, -3…' }) fileName!: string;
  @ApiProperty({ example: '29-11-2026/lich-giao-VL00007-20261123.png', description: 'Đường dẫn TƯƠNG ĐỐI trong thư mục lưu ảnh' }) path!: string;
}
