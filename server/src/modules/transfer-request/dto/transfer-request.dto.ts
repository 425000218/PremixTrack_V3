// DTO của /transfer-requests (F09; GV-05 class-validator, GV-12 Swagger).
// DTO chỉ kiểm dạng dữ liệu; quy tắc (kg nguyên > 0, hai nhà máy khác nhau, ngày cần ≥ hôm nay, MATCHED cần số TO, kg ≤ dư) service kiểm lại
// bằng domain/requestRules.ts và transferSuggestion.ts nên lỗi theo trường có thông báo tiếng Việt thống nhất.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { ALERT_LEVELS } from '../../position/domain/calculatePosition.js';
import { MANUAL_DIRECTIONS } from '../domain/manualTransfer.js';
import { MAX_EXPORT_IDS, TARGET_STATUSES, TRANSFER_NUMBER_MAX_LENGTH, TRANSFER_REQUEST_STATUSES, type TransferRequestStatus } from '../domain/requestRules.js';
import { TIMELINE_STEPS } from '../domain/timeline.js';
import { TRANSFER_REQUEST_SORT_COLUMNS } from '../ports.js';

const dateMessage = (field: string) => ({ message: `${field} phải là ngày YYYY-MM-DD` });
const num = { message: 'Phải là số' };

export class ListSourcesQueryDto {
  @ApiProperty({ minimum: 1, description: 'Id nhà máy NHẬN (cặp đang thiếu)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId: number;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId: number;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt YYYY-MM-DD; bỏ trống = ngày chốt mới nhất đã nạp On Hand' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('snapshotDate'))
  snapshotDate?: string;
}

export class ListTransferRequestsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TRANSFER_REQUEST_SORT_COLUMNS, default: 'requestCode', description: 'Mặc định: số đề nghị giảm dần' })
  @IsOptional()
  @IsIn(TRANSFER_REQUEST_SORT_COLUMNS as unknown as string[], { message: `Chỉ sắp xếp theo: ${TRANSFER_REQUEST_SORT_COLUMNS.join(', ')}` })
  declare sort?: string;

  @ApiPropertyOptional({ enum: TRANSFER_REQUEST_STATUSES })
  @IsOptional()
  @IsIn(TRANSFER_REQUEST_STATUSES as unknown as string[], { message: `Trạng thái chỉ là: ${TRANSFER_REQUEST_STATUSES.join(', ')}` })
  status?: TransferRequestStatus;

  @ApiPropertyOptional({ description: 'Id nhà máy CHO' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  fromFactoryId?: number;

  @ApiPropertyOptional({ description: 'Id nhà máy NHẬN' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  toFactoryId?: number;

  @ApiPropertyOptional({ description: 'Id nhà máy là bên cho HOẶC bên nhận (chi tiết cặp: mục "đang gửi"); ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Id nguyên liệu (chi tiết cặp: dùng cùng factoryId)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId?: number;

  @ApiPropertyOptional({ format: 'date', description: 'Từ ngày tạo (gồm cả ngày này)' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('dateFrom'))
  dateFrom?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Đến ngày tạo (gồm cả ngày này)' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage('dateTo'))
  dateTo?: string;
}

export class CreateTransferRequestDto {
  @ApiProperty({ minimum: 1, description: 'Nhà máy CHO' }) @IsNumber({}, num) fromFactoryId: number;
  @ApiProperty({ minimum: 1, description: 'Nhà máy NHẬN; phải khác nhà máy cho' }) @IsNumber({}, num) toFactoryId: number;
  @ApiProperty({ minimum: 1 }) @IsNumber({}, num) materialId: number;
  @ApiProperty({ minimum: 1, description: 'Số kg nguyên > 0, không vượt lượng dư của nhà máy cho (server tính lại, BR-60, BR-63)' }) @IsNumber({}, num) requestedQtyKg: number;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, description: 'Không trước hôm nay; bỏ trống = hôm nay + TransferLeadDays (BR-64)' })
  @IsOptional()
  @IsString({ message: 'needByDate phải là chuỗi YYYY-MM-DD' })
  needByDate?: string | null;
}

export class ManualTransferOptionsQueryDto {
  @ApiProperty({ minimum: 1, description: 'Id nhà máy đang xem' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId: number;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId: number;
}

/** Tham số của GET /transfer-requests/manual-preview (BR-83). Quy tắc nghiệp vụ (kg nguyên > 0, hai nhà máy khác nhau) domain kiểm như lúc tạo. */
export class ManualTransferPreviewQueryDto extends ManualTransferOptionsQueryDto {
  @ApiProperty({ minimum: 1, description: 'Nhà máy còn lại, đang theo dõi nguyên liệu và khác nhà máy đang xem (BR-71)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  partnerFactoryId: number;

  @ApiProperty({ enum: MANUAL_DIRECTIONS, description: 'OUT: nhà máy đang xem là bên cho; IN: nhà máy đang xem là bên nhận' })
  @IsIn(MANUAL_DIRECTIONS)
  direction: string;

  @ApiProperty({ minimum: 1, description: 'Số kg nguyên > 0, không vượt trần của nhà máy cho (BR-72)' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  requestedQtyKg: number;
}

export class CreateManualTransferRequestDto {
  @ApiProperty({ minimum: 1, description: 'Nhà máy đang xem' }) @IsNumber({}, num) factoryId: number;
  @ApiProperty({ minimum: 1, description: 'Nhà máy còn lại, đang theo dõi nguyên liệu và khác nhà máy đang xem (BR-71)' }) @IsNumber({}, num) partnerFactoryId: number;
  @ApiProperty({ enum: MANUAL_DIRECTIONS, description: 'OUT: nhà máy đang xem là bên cho; IN: nhà máy đang xem là bên nhận' }) @IsString({ message: 'direction bắt buộc' }) direction: string;
  @ApiProperty({ minimum: 1 }) @IsNumber({}, num) materialId: number;
  @ApiProperty({ minimum: 1, description: 'Số kg nguyên > 0, không vượt trần của nhà máy cho (server tính lại, BR-72)' }) @IsNumber({}, num) requestedQtyKg: number;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, description: 'Không trước hôm nay; bỏ trống = hôm nay + TransferLeadDays (BR-64)' })
  @IsOptional()
  @IsString({ message: 'needByDate phải là chuỗi YYYY-MM-DD' })
  needByDate?: string | null;
  @ApiPropertyOptional({ type: Boolean, description: 'true: đã xác nhận chuyển làm nhà máy cho xuống dưới mức giữ (BR-73)' })
  @IsOptional()
  @IsBoolean({ message: 'confirmBelowWarning phải là true hoặc false' })
  confirmBelowWarning?: boolean;
}

export class ChangeTransferStatusDto {
  @ApiProperty({ enum: TARGET_STATUSES, description: 'MATCHED (bắt buộc transferNumber), EXPIRED hoặc CANCELLED (BR-63)' })
  @IsString({ message: `status bắt buộc, một trong ${TARGET_STATUSES.join(', ')}` })
  status: string;

  @ApiPropertyOptional({ maxLength: TRANSFER_NUMBER_MAX_LENGTH, nullable: true, description: 'Số TO; chỉ dùng và bắt buộc khi MATCHED (BR-63, BR-65)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  transferNumber?: string | null;
}

export class ApproveTransferRequestDto {
  @ApiProperty({ type: String, format: 'date', example: '2026-11-23', description: 'Ngày xuất dự kiến YYYY-MM-DD, không trước hôm nay theo APP_TIMEZONE (BR-67)' })
  @IsOptional()
  @IsString({ message: 'plannedShipDate phải là chuỗi YYYY-MM-DD' })
  plannedShipDate?: string;
}

export class ExportTransferRequestsDto {
  @ApiProperty({ type: [Number], description: `Mã các đề nghị cần xuất, 1 → ${MAX_EXPORT_IDS}` })
  @IsArray({ message: 'ids bắt buộc, là mảng' })
  @ArrayMinSize(1, { message: 'ids cần ít nhất một mã' })
  @ArrayMaxSize(MAX_EXPORT_IDS, { message: `ids tối đa ${MAX_EXPORT_IDS} mã` })
  @IsInt({ each: true, message: 'Mỗi mã là số nguyên dương' })
  @Min(1, { each: true, message: 'Mỗi mã là số nguyên dương' })
  ids: number[];
}

/** Một đề nghị điều chuyển trả ra API. */
export class TransferRequestView {
  @ApiProperty() transferRequestId: number;
  @ApiProperty({ example: 'TR261116-001' }) requestCode: string;
  @ApiProperty({ type: String, format: 'date' }) requestDate: string;
  @ApiProperty() fromFactoryId: number;
  @ApiProperty() fromFactoryCode: string;
  @ApiProperty({ type: String, nullable: true }) fromFactoryName: string | null;
  @ApiProperty() toFactoryId: number;
  @ApiProperty() toFactoryCode: string;
  @ApiProperty({ type: String, nullable: true }) toFactoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() requestedQtyKg: number;
  @ApiProperty({ type: String, format: 'date' }) needByDate: string;
  @ApiProperty({ enum: TRANSFER_REQUEST_STATUSES }) requestStatus: string;
  @ApiProperty({ type: String, nullable: true }) matchedTransferNumber: string | null;
  @ApiProperty() createdByName: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày xuất dự kiến (BR-67)' }) plannedShipDate: string | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true, description: 'Chỉ ở danh sách, dòng SENT: ngày điền sẵn ở hộp Đồng ý = max(hôm nay, ngày cần − TransferLeadDays) (Q-117)' })
  defaultPlannedShipDate?: string | null;
}

/** Kết quả Đồng ý: đề nghị MATCHED kèm thông tin lần gửi ERP. */
export class ApprovedTransferRequestView extends TransferRequestView {
  @ApiProperty({ description: 'true: ERP đã có TO từ lần gửi trước, không tạo TO thứ hai (BR-68)' }) idempotentReplay: boolean;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày người dùng vừa chọn' }) requestedPlannedShipDate: string;
  @ApiProperty({ description: 'true: ERP giữ ngày xuất của lần gửi đầu, khác ngày vừa chọn (Q-109)' }) plannedShipDateChanged: boolean;
}

class LocalizedTextView {
  @ApiProperty() vi: string;
  @ApiProperty() en: string;
}

/** Một bước của dòng thời gian; chỉ gồm các trường được phép (Q-114). */
export class TimelineStepView {
  @ApiProperty({ enum: TIMELINE_STEPS }) step: string;
  @ApiProperty({ enum: ['DONE', 'FAILED', 'IN_PROGRESS', 'WAITING', 'SKIPPED'] }) state: string;
  @ApiProperty({ type: String, nullable: true, description: 'Người thực hiện; bước đã xuất, đã nhận ghi ERP' }) actor: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true, description: 'Thời điểm UTC' }) occurredAt: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Thời điểm theo APP_TIMEZONE, YYYY-MM-DD HH:mm:ss' }) occurredAtLocal: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Bước đã xuất, đã nhận chỉ có ngày' }) date: string | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Số thứ tự lần gửi ERP' }) attempt: number | null;
  @ApiProperty({ type: String, nullable: true }) transferNumber: string | null;
  @ApiProperty({ type: Boolean, nullable: true }) idempotentReplay: boolean | null;
  @ApiProperty({ type: String, nullable: true }) errorCode: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Mã lỗi nghiệp vụ của ERP' }) erpErrorCode: string | null;
  @ApiProperty({ type: LocalizedTextView, nullable: true }) errorMessage: LocalizedTextView | null;
}

class TimelineAutoIssueView {
  @ApiProperty({ enum: ['AUTO_SHIP_BLOCKED', 'AUTO_RECEIVE_BLOCKED', 'AUTO_PROCESS_BLOCKED'] }) kind: string;
  @ApiProperty({ type: LocalizedTextView }) message: LocalizedTextView;
}

/** Dòng thời gian của một đề nghị (AC-SUP-14.25, .26). */
export class TransferRequestTimelineView {
  @ApiProperty() transferRequestId: number;
  @ApiProperty() requestCode: string;
  @ApiProperty({ enum: TRANSFER_REQUEST_STATUSES }) requestStatus: string;
  @ApiProperty({ type: String, nullable: true }) matchedTransferNumber: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) plannedShipDate: string | null;
  @ApiProperty({ type: [TimelineStepView] }) steps: TimelineStepView[];
  @ApiProperty({ type: TimelineAutoIssueView, nullable: true, description: 'Cảnh báo tự xuất, tự nhận của ERP đã phân loại' }) autoIssue: TimelineAutoIssueView | null;
}

/** Một dòng đề xuất nguồn điều chuyển trả ra API. */
export class TransferSourceView {
  @ApiProperty({ type: String, format: 'date', description: 'Ngày chốt đã dùng để tính' }) snapshotDate: string;
  @ApiProperty() fromFactoryId: number;
  @ApiProperty() fromFactoryCode: string;
  @ApiProperty({ type: String, nullable: true }) fromFactoryName: string | null;
  @ApiProperty() toFactoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ description: 'Lượng dư của nhà máy cho (BR-60), kg nguyên' }) surplusKg: number;
  @ApiProperty({ description: 'Lượng thiếu của nhà máy nhận = gợi ý mua BR-25a sau BR-62 (BR-61)' }) shortageKg: number;
  @ApiProperty({ description: 'min(thiếu, dư) (BR-61); chỉ trả dòng > 0' }) suggestedKg: number;
  @ApiProperty({ enum: ALERT_LEVELS, description: 'Mức cảnh báo của cặp nhà máy cho' }) level: string;
  @ApiProperty({ description: 'Tồn khả dụng của nhà máy cho (BR-03)' }) availableKg: number;
  @ApiProperty({ description: 'Tiêu hao/ngày của nhà máy cho (BR-08)' }) dailyKg: number;
  @ApiProperty({ description: 'Số ngày Cảnh báo hiệu lực của cặp nhà máy cho (kể cả ghi đè)' }) warningDays: number;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày cần mặc định = hôm nay + TransferLeadDays (BR-64)' }) needByDate: string;
}

/** Bộ số của một nhà máy ở hộp thoại Chuyển hàng; server tính sẵn, giao diện không tính lại (G3). */
export class ManualTransferFactoryView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty({ enum: ALERT_LEVELS }) level: string;
  @ApiProperty({ description: 'Cặp có số tồn ở ngày chốt' }) hasStock: boolean;
  @ApiProperty({ description: 'Tồn khả dụng (BR-03)' }) availableKg: number;
  @ApiProperty({ description: 'Tổng đề nghị SENT đi từ cặp' }) sentOutKg: number;
  @ApiProperty({ description: 'Tổng TO Created có ngày xuất dự kiến đi từ cặp' }) plannedOutKg: number;
  @ApiProperty({ description: 'Trần khi nhà máy này là bên cho, kg nguyên (BR-72)' }) capKg: number;
  @ApiProperty({ description: 'Số kg chuyển được mà không phải xác nhận, kg nguyên (BR-60, BR-73)' }) surplusKg: number;
  @ApiProperty({ description: 'Mức giữ = số ngày Cảnh báo hiệu lực × tiêu hao/ngày (BR-73)' }) warningReserveKg: number;
}

/** Dữ liệu cho hộp thoại Chuyển hàng, tính ở ngày chốt mới nhất (Q-122). */
export class ManualTransferOptionsView {
  @ApiProperty({ type: String, format: 'date', description: 'Ngày chốt mới nhất đã dùng để tính' }) snapshotDate: string;
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày cần mặc định = hôm nay + TransferLeadDays (BR-64)' }) needByDate: string;
  @ApiProperty({ type: ManualTransferFactoryView, description: 'Nhà máy đang xem: là bên cho ở chiều OUT' }) viewed: ManualTransferFactoryView;
  @ApiProperty({ type: [ManualTransferFactoryView], description: 'Nhà máy còn dùng đang theo dõi nguyên liệu, khác nhà máy đang xem: là bên cho ở chiều IN' }) partners: ManualTransferFactoryView[];
}

export class ManualPreviewStockView {
  @ApiProperty({ description: 'Tồn khả dụng hoặc lượng còn lại / nhận đủ, kg' }) kg: number;
  @ApiProperty({ type: Number, nullable: true, description: 'Số ngày dùng được, 1 chữ số lẻ (BR-09); null khi không nhu cầu' }) doi: number | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày hết hàng (BR-09)' }) stockoutDate: string | null;
  @ApiProperty({ enum: ALERT_LEVELS, description: 'Mức theo ngưỡng hiệu lực của cặp (BR-10, BR-11)' }) level: string;
}

export class ManualPreviewFactoryView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty({ type: ManualPreviewStockView, nullable: true, description: 'null: chưa có số tồn ở ngày chốt' }) current: ManualPreviewStockView | null;
  @ApiProperty({ type: ManualPreviewStockView, description: 'Sau khi chuyển' }) after: ManualPreviewStockView;
}

export class ManualPreviewDonorView extends ManualPreviewFactoryView {
  @ApiProperty({ description: 'Tổng đề nghị SENT đi từ cặp' }) sentOutKg: number;
  @ApiProperty({ description: 'Tổng TO Created có ngày xuất dự kiến đi từ cặp' }) plannedOutKg: number;
  @ApiProperty({ description: 'Lượng đã hứa chuyển trước đó = hai số trên, đã trừ trong after' }) committedKg: number;
}

/** Xem trước hai kho trước và sau khi chuyển (BR-83); chỉ đọc, không giữ chỗ. */
export class ManualTransferPreviewView {
  @ApiProperty({ type: String, format: 'date', description: 'Ngày chốt mới nhất đã dùng để tính' }) snapshotDate: string;
  @ApiProperty() factoryId: number;
  @ApiProperty() partnerFactoryId: number;
  @ApiProperty({ enum: MANUAL_DIRECTIONS }) direction: string;
  @ApiProperty() materialId: number;
  @ApiProperty() requestedQtyKg: number;
  @ApiProperty({ type: ManualPreviewDonorView }) donor: ManualPreviewDonorView;
  @ApiProperty({ type: ManualPreviewFactoryView }) receiver: ManualPreviewFactoryView;
}

/** Một dòng TO gợi ý khớp (BR-65). */
export class MatchCandidateView {
  @ApiProperty() transferId: number;
  @ApiProperty() transferNumber: string;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() fromFactoryId: number;
  @ApiProperty() fromFactoryCode: string;
  @ApiProperty() toFactoryId: number;
  @ApiProperty() toFactoryCode: string;
  @ApiProperty() transferStatus: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) shippedDate: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) receivedDate: string | null;
  @ApiProperty() transferQtyKg: number;
  @ApiProperty() shippedQtyKg: number;
  @ApiProperty() receivedQtyKg: number;
  @ApiProperty() batchId: number;
  @ApiProperty({ type: String, format: 'date', description: 'Ngày chốt của lần nạp ghi dòng TO này (≥ ngày tạo đề nghị)' }) batchSnapshotDate: string;
  @ApiProperty({ type: String, format: 'date-time' }) batchImportedAt: string;
}
