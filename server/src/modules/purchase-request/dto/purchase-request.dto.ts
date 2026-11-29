// DTO của /purchase-requests (F08; GV-05 class-validator, GV-12 Swagger).
// DTO chỉ kiểm dạng dữ liệu; quy tắc (kg nguyên > 0, ngày cần ≥ hôm nay, MATCHED cần số PO...) service kiểm lại bằng domain/requestRules.ts,
// nên lỗi theo trường có đường dẫn lines[i].field và thông báo tiếng Việt thống nhất.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { ALERT_LEVELS } from '../../position/domain/calculatePosition.js';
import { ERP_PURCHASE_STATUSES, ERP_SEND_OUTCOMES, ERP_VIEW_STATES } from '../domain/erpPurchaseRequest.js';
import { MAX_CREATE_LINES, PO_NUMBER_MAX_LENGTH, REQUEST_STATUSES, TARGET_STATUSES, type RequestStatus } from '../domain/requestRules.js';
import { REQUEST_SORT_COLUMNS } from '../ports.js';
import { SUGGESTION_SORT_COLUMNS } from '../services/suggestion-query.js';

const dateMessage = (field: string) => ({ message: `${field} phải là ngày YYYY-MM-DD` });

export class ListSuggestionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: SUGGESTION_SORT_COLUMNS, default: 'level', description: 'Mặc định: mức nặng trước' })
  @IsOptional()
  @IsIn(SUGGESTION_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${SUGGESTION_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt YYYY-MM-DD; bỏ trống = ngày chốt mới nhất đã nạp On Hand' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('snapshotDate'))
  snapshotDate?: string;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ enum: ALERT_LEVELS, description: 'Mức cảnh báo của cặp' })
  @IsOptional()
  @IsIn(ALERT_LEVELS as unknown as string[], { message: `Mức chỉ là: ${ALERT_LEVELS.join(', ')}` })
  level?: (typeof ALERT_LEVELS)[number];
}

export class ListRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: REQUEST_SORT_COLUMNS, default: 'createdAt', description: 'Mặc định: đề nghị mới nhất trước' })
  @IsOptional()
  @IsIn(REQUEST_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${REQUEST_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ enum: REQUEST_STATUSES })
  @IsOptional()
  @IsIn(REQUEST_STATUSES as unknown as string[], { message: `Trạng thái chỉ là: ${REQUEST_STATUSES.join(', ')}` })
  status?: RequestStatus;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ format: 'date', description: 'Từ ngày tạo (gồm cả ngày này)' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('dateFrom'))
  dateFrom?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Đến ngày tạo (gồm cả ngày này)' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('dateTo'))
  dateTo?: string;
}

/** Một dòng của POST /purchase-requests (chỉ để mô tả Swagger; kiểm thật ở domain parseCreateBody). */
export class NewRequestLineDto {
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ minimum: 1, description: 'Số kg nguyên > 0 (BR-01a); mặc định ở form = lượng gợi ý' }) requestedQtyKg: number;
  @ApiPropertyOptional({ nullable: true, description: 'Id NCC; form điền sẵn = NCC của dòng PO Pending gần nhất của cặp' }) supplierId?: number | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, description: 'Không trước hôm nay; form điền sẵn = ngày dự kiến hết hàng' }) needByDate?: string | null;
}

export class CreateRequestsDto {
  @ApiProperty({ type: [NewRequestLineDto], description: `1 → ${MAX_CREATE_LINES} dòng; mỗi cặp (nhà máy, NL) một dòng. Một dòng lỗi → không ghi dòng nào` })
  @IsArray({ message: 'lines bắt buộc, là mảng' })
  @ArrayMinSize(1, { message: 'lines cần ít nhất một dòng' })
  @ArrayMaxSize(MAX_CREATE_LINES, { message: `lines tối đa ${MAX_CREATE_LINES} dòng` })
  lines: unknown[];
}

export class ChangeStatusDto {
  @ApiProperty({ enum: TARGET_STATUSES, description: 'MATCHED (bắt buộc poNumber), EXPIRED hoặc CANCELLED (BR-27a)' })
  @IsString({ message: `status bắt buộc, một trong ${TARGET_STATUSES.join(', ')}` })
  status: string;

  @ApiPropertyOptional({ maxLength: PO_NUMBER_MAX_LENGTH, nullable: true, description: 'Số PO; chỉ dùng và bắt buộc khi MATCHED (BR-27)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  poNumber?: string | null;
}

export class ExportRequestsDto {
  @ApiProperty({ type: [Number], description: `Mã các đề nghị cần xuất, 1 → ${MAX_CREATE_LINES}` })
  @IsArray({ message: 'ids bắt buộc, là mảng' })
  @ArrayMinSize(1, { message: 'ids cần ít nhất một mã' })
  @ArrayMaxSize(MAX_CREATE_LINES, { message: `ids tối đa ${MAX_CREATE_LINES} mã` })
  @IsInt({ each: true, message: 'Mỗi mã là số nguyên dương' })
  @Min(1, { each: true, message: 'Mỗi mã là số nguyên dương' })
  ids: number[];
}

/** Một đề nghị mua trả ra API. */
export class PurchaseRequestView {
  @ApiProperty() requestId: number;
  @ApiProperty({ example: 'PR261026-001' }) requestCode: string;
  @ApiProperty({ type: String, format: 'date' }) requestDate: string;
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ type: Number, nullable: true }) supplierId: number | null;
  @ApiProperty({ type: String, nullable: true }) supplierCode: string | null;
  @ApiProperty({ type: String, nullable: true }) supplierName: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Tên viết tắt NCC (Q-130); null = chưa có' }) supplierShortName: string | null;
  @ApiProperty() requestedQtyKg: number;
  @ApiProperty({ type: String, format: 'date', nullable: true }) needByDate: string | null;
  @ApiProperty({ enum: REQUEST_STATUSES }) requestStatus: string;
  @ApiProperty({ type: String, nullable: true }) matchedPoNumber: string | null;
  @ApiProperty() createdByName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
}

/** Một dòng gợi ý mua trả ra API. */
export class SuggestionView {
  @ApiProperty({ type: String, format: 'date', description: 'Ngày chốt đã dùng để tính' }) snapshotDate: string;
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ enum: ALERT_LEVELS }) level: string;
  @ApiProperty({ type: Number, nullable: true }) doi: number | null;
  @ApiProperty({ description: 'Tiêu hao/ngày (BR-08)' }) dailyKg: number;
  @ApiProperty({ description: 'Số ngày tiêu hao gợi ý theo BR-25: 10 hoặc 8' }) coverDays: number;
  @ApiProperty({ description: 'Lượng BR-25 = số ngày × tiêu hao/ngày' }) baseKg: number;
  @ApiProperty({ description: 'PO chưa giao của cặp ở ngày chốt (BR-19b)' }) poPendingKg: number;
  @ApiProperty({ description: 'Tổng đề nghị đang SENT của cặp' }) sentKg: number;
  @ApiProperty({ description: 'Tổng đề nghị điều chuyển đang SENT đến cặp (BR-62)' }) transferInboundKg: number;
  @ApiProperty({ description: 'Tổng TO Created có ngày xuất dự kiến đến cặp (BR-69)' }) plannedTransferInKg: number;
  @ApiProperty({ description: 'Hàng đang đi đường đến cặp (BR-20, Q-110)' }) inTransitKg: number;
  @ApiProperty({ description: 'max(0, baseKg − poPendingKg − sentKg − transferInboundKg − plannedTransferInKg − inTransitKg) (BR-25a, BR-62, Q-110); chỉ trả dòng > 0' }) suggestedKg: number;
  @ApiProperty({ type: String, format: 'date', nullable: true }) stockoutDate: string | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Thiếu nguồn 28 ngày (kg nguyên): phần PO còn lại không đáp ứng nếu mọi lần giao trong C+1 … C+28 đủ k × U (Q-132); cách tính riêng của cột này, khác lượng BR-25 và số thiếu nguồn BR-36; null = không thiếu' }) sourceShortageKg: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'NCC điền sẵn (NCC của dòng PO Pending gần nhất)' }) supplierId: number | null;
  @ApiProperty({ type: String, nullable: true }) supplierName: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Tên viết tắt NCC (Q-130); null = chưa có' }) supplierShortName: string | null;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày cần điền sẵn: ngày dự kiến hết hàng, sớm hơn hôm nay thì hôm nay' }) needByDate: string;
}

/** Đề nghị phía ERP (hợp đồng MOCK_SV). */
export class ErpPurchaseRequestView {
  @ApiProperty({ example: 'PR261129-001' }) requestCode: string;
  @ApiProperty({ enum: ERP_PURCHASE_STATUSES }) status: string;
  @ApiProperty({ type: String, nullable: true, description: 'Số PO người mua đã tạo trên ERP' }) poNo: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Thời điểm ERP nhận (chuỗi ISO của ERP)' }) receivedAt: string | null;
}

/** Kết quả gửi một đề nghị sang ERP (AC-SUP-07.21 → .24, .26). */
export class ErpSendResultView {
  @ApiProperty({ enum: ERP_SEND_OUTCOMES, description: 'SENT vừa nhận · REPLAY ERP đã có từ trước · FAILED chưa gửi được · NOT_CONFIGURED · INCOMPLETE thiếu NCC/ngày cần' }) outcome: string;
  @ApiProperty({ type: String, nullable: true, example: 'ERP_TIMEOUT' }) code: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Thông báo tiếng Việt chung theo mã (không kèm URL, khóa, thân phản hồi ERP)' }) message: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'X-Request-Id của lần gọi, để đối chiếu nhật ký ERP' }) correlationId: string | null;
  @ApiProperty({ type: ErpPurchaseRequestView, nullable: true }) erp: ErpPurchaseRequestView | null;
}

/** Đề nghị vừa tạo kèm kết quả gửi ERP. */
export class CreatedPurchaseRequestView extends PurchaseRequestView {
  @ApiProperty({ type: ErpSendResultView }) erp: ErpSendResultView;
}

/** Trạng thái phía ERP ở khung chi tiết (AC-SUP-07.25). */
export class ErpStatusViewDto {
  @ApiProperty({ enum: ERP_VIEW_STATES, description: 'NOT_CONFIGURED · NOT_FOUND ERP chưa có · RECEIVED đã nhận · PO_CREATED đã có PO · UNKNOWN lỗi hoặc quá giờ' }) state: string;
  @ApiProperty({ type: String, nullable: true }) poNo: string | null;
  @ApiProperty({ type: String, nullable: true }) receivedAt: string | null;
  @ApiProperty({ type: String, nullable: true }) correlationId: string | null;
}
