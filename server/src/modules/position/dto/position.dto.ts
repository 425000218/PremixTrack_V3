// DTO của GET /position, /position/detail, /position/snapshot-dates (F04a). Chỉ đọc: không có DTO ghi (nhu cầu sửa tay là F04b).
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsDateString, IsIn,IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination.js';
import { MATERIAL_GROUPS, type MaterialGroup } from '../../master-data/ports.js';
import { ALERT_LEVELS, type AlertLevel, type DataWarning } from '../domain/calculatePosition.js';
import { EXPORT_COLUMN_KEYS, EXPORT_LANGS, type ExportColumnKey, type ExportLang } from '../domain/positionExport.js';
import { POSITION_SORT_COLUMNS } from '../services/position-query.js';

/** Mọi mã cờ của vị thế (DataWarning): cờ dữ liệu của calculatePosition và 3 cờ BR-49 → BR-51 của stockFlags (bước 12). */
export const POSITION_FLAGS = [
  'MISSING_SOH',
  'MISSING_FORECAST',
  'MISSING_MOVEMENT',
  'FEW_ACTIVE_DAYS',
  'BLOCKED_EXCEEDS_SOH',
  'MISSING_PO_PENDING',
  'PO_LATE_RECEIPT',
  'PREV_MONTH_USAGE',
  'DEMAND_OVERRIDE',
  'FORECAST_NEWER_THAN_OVERRIDE',
  'UNUSED_STOCK',
  'REORDER_NEEDED',
  'USAGE_DEVIATION',
] as const satisfies readonly DataWarning[];

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
const sortMessage = { message: `Chỉ sắp xếp theo: ${POSITION_SORT_COLUMNS.join(', ')}` };
const dateMessage = { message: 'snapshotDate phải là ngày YYYY-MM-DD' };
const levelMessage = `Mức chỉ là: ${ALERT_LEVELS.join(', ')}`;
/** "A,B" → ['A', 'B'] (bỏ khoảng trắng, mục rỗng); giá trị không phải chuỗi giữ nguyên để IsArray / IsIn báo lỗi. */
const commaList = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter((s) => s !== '') : value);
/** Query "true" / "false" → boolean; giá trị khác giữ nguyên để IsBoolean báo lỗi. */
const toBoolean = ({ value }: { value: unknown }) => (value === 'true' ? true : value === 'false' ? false : value);

export class ListPositionQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: POSITION_SORT_COLUMNS, default: 'factoryCode', description: 'Mặc định: theo nhà máy, cùng nhà máy theo mã NL (AC-POS-01.71)' })
  @IsOptional()
  @IsIn(POSITION_SORT_COLUMNS as unknown as string[], sortMessage)
  declare sort?: string;

  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt YYYY-MM-DD; bỏ trống = ngày mới nhất đã nạp. Ngày chưa nạp → 404' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage)
  snapshotDate?: string;

  @ApiPropertyOptional({ description: 'Id nhà máy; ngoài phạm vi được giao → 403' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId?: number;

  @ApiPropertyOptional({ description: 'Category, khớp đúng (GET /materials/categories), không phân biệt hoa thường' })
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MaxLength(50)
  category?: string;

  @ApiPropertyOptional({ enum: MATERIAL_GROUPS })
  @IsOptional()
  @IsIn(MATERIAL_GROUPS as unknown as string[], { message: `Nhóm chỉ là: ${MATERIAL_GROUPS.join(', ')}` })
  materialGroup?: MaterialGroup;

  @ApiPropertyOptional({ enum: ALERT_LEVELS, isArray: true, description: 'Một hoặc nhiều mức, cách nhau dấu phẩy (vd level=CRITICAL,WARNING): cặp thuộc một trong các mức (AC-POS-01.72)' })
  @IsOptional()
  @Transform(commaList)
  @IsArray()
  @ArrayNotEmpty({ message: levelMessage })
  @IsIn(ALERT_LEVELS as unknown as string[], { each: true, message: levelMessage })
  level?: AlertLevel[];

  @ApiPropertyOptional({ enum: POSITION_FLAGS, description: 'Chỉ cặp có cờ này' })
  @IsOptional()
  @IsIn(POSITION_FLAGS as unknown as string[], { message: `Cờ chỉ là: ${POSITION_FLAGS.join(', ')}` })
  flag?: DataWarning;

  @ApiPropertyOptional({ type: Boolean, description: 'true: chỉ cặp có tồn khóa (blockedKg > 0), khác cờ BLOCKED_EXCEEDS_SOH; false hoặc bỏ trống: không lọc (AC-POS-01.73)' })
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean({ message: 'blocked chỉ là true hoặc false' })
  blocked?: boolean;
}

export class PositionDetailQueryDto {
  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt; bỏ trống = ngày mới nhất' })
  @IsOptional()
  @IsDateString({ strict: true }, dateMessage)
  snapshotDate?: string;

  @ApiProperty({ description: 'Id nhà máy' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  factoryId: number;

  @ApiProperty({ description: 'Id nguyên liệu' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  materialId: number;
}

export class ThresholdsView {
  @ApiProperty() criticalDays: number;
  @ApiProperty() warningDays: number;
  @ApiProperty() overstockDays: number;
  @ApiProperty({ enum: ['DEFAULT', 'LOW_USAGE', 'OVERRIDE'] }) source: string;
}

export class PoAgeView {
  @ApiProperty() months: number;
  @ApiProperty() days: number;
}

export class UsageDeviationView {
  @ApiProperty({ enum: ['UP', 'DOWN'], description: 'UP: tiêu hao thực tế cao hơn chuẩn; DOWN: thấp hơn' }) direction: string;
  @ApiProperty({ description: 'Độ lệch tuyệt đối, %, làm tròn 1 chữ số (BR-51)' }) percent: number;
}

export class AfterShipView {
  @ApiProperty({ description: 'max(0, tồn khả dụng − chờ xuất)' }) remainingKg: number;
  @ApiProperty({ description: 'Số ngày sau xuất, 1 số lẻ (BR-82)' }) doi: number;
  @ApiProperty({ enum: ALERT_LEVELS }) level: string;
}

export class PendingTransferView {
  @ApiProperty({ description: 'Tổng kg TO Created đi từ cặp' }) outKg: number;
  @ApiProperty() outCount: number;
  @ApiProperty({ description: 'Tổng kg TO Created đến cặp' }) inKg: number;
  @ApiProperty() inCount: number;
  @ApiProperty({ type: AfterShipView, nullable: true, description: 'null khi không có chờ xuất, NO_DEMAND hoặc không có số tồn' }) afterShip: AfterShipView | null;
}

export class PendingTransferItemView {
  @ApiProperty() transferNumber: string;
  @ApiProperty({ enum: ['OUT', 'IN'] }) direction: string;
  @ApiProperty({ description: 'Mã nhà máy bên kia' }) otherFactoryCode: string;
  @ApiProperty() qtyKg: number;
  @ApiProperty({ type: String, format: 'date', description: 'OUT: ngày xuất dự kiến; IN: ngày về dự kiến (ngày xuất + TransferLeadDays)' }) date: string;
  @ApiProperty({ description: 'Ngày xuất dự kiến trước hôm nay' }) overdue: boolean;
}

/** Một dòng bảng vị thế: mọi đại lượng của đặc tả 5.4 (trừ dự phóng 28 ngày: bước 13). */
export class PositionRowView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() category: string;
  @ApiProperty({ enum: MATERIAL_GROUPS }) materialGroup: string;
  @ApiProperty() sohKg: number;
  @ApiProperty() blockedKg: number;
  @ApiProperty({ description: 'BR-03, BR-04a: SOH − khóa, không âm' }) availableKg: number;
  @ApiProperty({ type: Number, nullable: true }) forecastMonthKg: number | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) forecastVersionDate: string | null;
  @ApiProperty({ enum: ['DEFAULT', 'SELECTED'], nullable: true, description: 'BR-55: dự báo theo file mặc định hay file chốt do người dùng chọn; null khi không có dự báo' }) forecastSource: 'DEFAULT' | 'SELECTED' | null;
  @ApiProperty({ type: Number, nullable: true }) demandOverrideKg: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Nhu cầu tháng dùng để tính: sửa tay, không có thì dự báo' }) demandMonthKg: number | null;
  @ApiProperty({ type: Number, nullable: true }) stdDailyKg: number | null;
  @ApiProperty({ type: Number, nullable: true }) mtdUsageKg: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Tiêu hao cả tháng liền trước (BR-06b); null khi không có Movement tháng trước' }) prevMonthUsageKg: number | null;
  @ApiProperty({ type: Number, nullable: true, description: 'BR-54: Tiêu hao MTD ÷ nhu cầu tháng đang dùng × 100, 1 số lẻ; null khi không có MTD hoặc nhu cầu' }) usageProgressPct: number | null;
  @ApiProperty({ description: 'BR-54: tổng kế hoạch giao (C, C+7], kể cả không PO, không cộng TO đi đường' }) delivery7dKg: number;
  @ApiProperty() activeDays: number;
  @ApiProperty() actualDailyKg: number;
  @ApiProperty() dailyKg: number;
  @ApiProperty({ type: Number, nullable: true, description: 'Hiển thị 1 số lẻ; null khi NO_DEMAND' }) doi: number | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) stockoutDate: string | null;
  @ApiProperty({ enum: ALERT_LEVELS }) level: string;
  @ApiProperty({ type: ThresholdsView }) thresholds: ThresholdsView;
  @ApiProperty() inTransitKg: number;
  @ApiProperty() poPendingKg: number;
  @ApiProperty() receivedAfterKg: number;
  @ApiProperty({ type: Number, nullable: true, description: 'BR-16a: chỉ hiển thị' }) coverDoi: number | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Hết hàng tính cả PO = ngày chốt + phần nguyên số ngày được bảo vệ (AC-POS-01.75); chỉ hiển thị' }) coverStockoutDate: string | null;
  @ApiProperty({ type: PoAgeView, nullable: true, description: 'BR-19c: tuổi dòng PO trễ hạn nhận cũ nhất' }) poLateAge: PoAgeView | null;
  @ApiProperty({ enum: POSITION_FLAGS, isArray: true }) dataWarnings: string[];
  @ApiProperty({ type: UsageDeviationView, nullable: true, description: 'BR-51: có khi cặp mang cờ USAGE_DEVIATION' }) usageDeviation: UsageDeviationView | null;
  @ApiProperty({ enum: ['ABOVE', 'ON_PACE', 'BELOW'], nullable: true, description: 'BR-37: Ngưỡng % so với nhịp ngày lịch của ngày chốt; ABOVE = cao hơn nhịp quá 10 điểm (giao diện tô đỏ); null khi không có Ngưỡng %' }) usagePaceStatus: 'ABOVE' | 'ON_PACE' | 'BELOW' | null;
  @ApiProperty({ type: PendingTransferView, nullable: true, description: 'BR-81, BR-82: TO chờ xuất, chờ về; null khi không có hoặc ngày chốt không phải mới nhất' }) pendingTransfer: PendingTransferView | null;
}

/** Dòng của GET /position: thêm hai mốc dự phóng (BR-34a) để bảng hiện mà không gọi chi tiết từng cặp. */
export class PositionListRowView extends PositionRowView {
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'BR-34a, tầng 1 (hàng đã lên lịch): mốc cần hàng về trước; null = không chạm trong 28 ngày hoặc NO_DEMAND (Q-065)' }) needByDate: string | null;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'BR-34a, tầng 2: mốc cần hàng về trước − lead time của NCC; có thể trước ngày chốt (đã trễ)' }) orderByDate: string | null;
  @ApiProperty({ type: String, enum: ['NO_SUPPLIER', 'NO_LEAD_TIME', 'BEYOND_HORIZON'], nullable: true, description: 'Lý do khi orderByDate null (NO_DEMAND: null)' }) orderByMissing: string | null;
}

export class DemandOverrideInEffectView {
  @ApiProperty() overrideId: number;
  @ApiProperty({ type: String, format: 'date' }) periodMonth: string;
  @ApiProperty() demandKg: number;
  @ApiProperty({ type: String, format: 'date' }) effectiveDate: string;
  @ApiProperty() reason: string;
  @ApiProperty() createdBy: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt: string;
}

export class PositionDetailRowView extends PositionRowView {
  @ApiProperty({ type: DemandOverrideInEffectView, nullable: true }) demandOverride: DemandOverrideInEffectView | null;
}

export class PoLineDetailView {
  @ApiProperty() poNumber: string;
  @ApiProperty() supplierCode: string;
  @ApiProperty() supplierName: string;
  @ApiProperty() remainingKg: number;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'Ngày tạo PO (cột Delivery date của file)' }) createdDate: string | null;
  @ApiProperty({ type: String, nullable: true }) lineStatus: string | null;
  @ApiProperty({ type: PoAgeView, nullable: true }) age: PoAgeView | null;
  @ApiProperty({ description: 'BR-19c: dòng trễ hạn nhận (tô đỏ)' }) lateReceipt: boolean;
}

export class TransitLineView {
  @ApiProperty() transferNumber: string;
  @ApiProperty() fromFactoryCode: string;
  @ApiProperty() status: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) shippedDate: string | null;
  @ApiProperty() shippedKg: number;
}

export class BlockLineView {
  @ApiProperty() blockId: number;
  @ApiProperty() blockedKg: number;
  @ApiProperty({ type: String, nullable: true }) reason: string | null;
  @ApiProperty({ type: String, format: 'date' }) startDate: string;
  @ApiProperty({ type: String, format: 'date', nullable: true }) endDate: string | null;
}

export class ReceiptAfterLineView {
  @ApiProperty() receiptNumber: string;
  @ApiProperty() poNumber: string;
  @ApiProperty({ type: String, format: 'date' }) inventoryDate: string;
  @ApiProperty() receivedKg: number;
}

export class PoAgeBasisView {
  @ApiProperty({ enum: ['SNAPSHOT', 'TODAY'] }) reference: string;
  @ApiProperty({ type: String, format: 'date' }) refDate: string;
  @ApiProperty() lateMonths: number;
}

export class PositionLinesView {
  @ApiProperty({ type: [PoLineDetailView], description: 'Cũ trước (FIFO); chỉ dòng còn lại > 0' }) purchaseOrders: PoLineDetailView[];
  @ApiProperty({ type: [TransitLineView] }) inTransit: TransitLineView[];
  @ApiProperty({ type: [BlockLineView] }) blocks: BlockLineView[];
  @ApiProperty({ type: [ReceiptAfterLineView] }) receiptsAfter: ReceiptAfterLineView[];
  @ApiProperty({ type: [PendingTransferItemView], description: 'BR-81: TO chờ xuất, chờ về theo ngày xuất dự kiến; rỗng ở ngày chốt cũ' }) pendingTransfers: PendingTransferItemView[];
}

export class DefaultSupplierView {
  @ApiProperty() supplierId: number;
  @ApiProperty() supplierCode: string;
  @ApiProperty() supplierName: string;
  @ApiProperty({ type: String, nullable: true, description: 'Tên viết tắt NCC (Q-130); null = chưa có' }) supplierShortName: string | null;
}

export class PositionDetailView {
  @ApiProperty({ type: String, format: 'date' }) snapshotDate: string;
  @ApiProperty({ type: PositionDetailRowView }) position: PositionDetailRowView;
  @ApiProperty({ type: PoAgeBasisView }) poAgeBasis: PoAgeBasisView;
  @ApiProperty({ type: PositionLinesView }) lines: PositionLinesView;
  @ApiProperty({
    type: DefaultSupplierView,
    nullable: true,
    description: 'NCC mặc định của cặp (BR-27d, mức đầu: NCC dòng PO Pending gần nhất tính đến C), điền sẵn "PO bổ sung sau" và đề nghị mua; null = cặp chưa có PO (Q-134)',
  })
  defaultSupplier: DefaultSupplierView | null;
}

/** GET /position/export: cùng tham số lọc, tìm, sắp xếp như GET /position (page, pageSize được chấp nhận nhưng bỏ qua: luôn xuất mọi dòng khớp). */
export class ExportPositionQueryDto extends ListPositionQueryDto {
  @ApiPropertyOptional({
    enum: EXPORT_COLUMN_KEYS,
    isArray: true,
    description: 'Cột xuất theo thứ tự hiển thị, cách nhau dấu phẩy (vd columns=factoryCode,materialCode,level,doi). Bỏ trống = các cột mặc định của bảng',
  })
  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.split(',').map((s) => s.trim()).filter((s) => s !== '') : value))
  @IsArray()
  @ArrayMaxSize(EXPORT_COLUMN_KEYS.length)
  @ArrayUnique()
  @IsIn(EXPORT_COLUMN_KEYS as unknown as string[], { each: true, message: `Cột chỉ là: ${EXPORT_COLUMN_KEYS.join(', ')}` })
  columns?: ExportColumnKey[];

  @ApiPropertyOptional({ enum: EXPORT_LANGS, default: 'vi', description: 'Ngôn ngữ của tiêu đề cột, mức và cờ trong file' })
  @IsOptional()
  @IsIn(EXPORT_LANGS as unknown as string[], { message: `Ngôn ngữ chỉ là: ${EXPORT_LANGS.join(', ')}` })
  lang?: ExportLang;
}

/** Hàng tổng của bảng Vị thế (GET /position/summary, AC-POS-01.69 → .70): tính trên mọi dòng khớp bộ lọc và ô tìm. */
export class PositionSummaryView {
  @ApiProperty({ description: 'Ngày chốt đã dùng' }) snapshotDate: string;
  @ApiProperty({ description: 'Số dòng khớp bộ lọc, ô tìm' }) rowCount: number;
  @ApiProperty() sohKg: number;
  @ApiProperty() blockedKg: number;
  @ApiProperty() availableKg: number;
  @ApiProperty() prevMonthUsageKg: number;
  @ApiProperty() mtdUsageKg: number;
  @ApiProperty() forecastMonthKg: number;
  @ApiProperty({ description: 'Σ nhu cầu tháng dùng để tính (sửa tay, không có thì dự báo)' }) demandMonthKg: number;
  @ApiProperty() dailyKg: number;
  @ApiProperty() actualDailyKg: number;
  @ApiProperty() stdDailyKg: number;
  @ApiProperty() inTransitKg: number;
  @ApiProperty() delivery7dKg: number;
  @ApiProperty() poPendingKg: number;
  @ApiProperty({ type: Number, nullable: true, description: 'Ngưỡng % gộp = Σ MTD ÷ Σ nhu cầu tháng × 100 (dòng có cả hai, nhu cầu > 0)' }) usagePct: number | null;
  @ApiProperty({ description: 'BR-37: nhịp chuẩn = ngày của ngày chốt ÷ số ngày của tháng × 100' }) pacePct: number;
  @ApiProperty({ enum: ['ABOVE', 'ON_PACE', 'BELOW'], nullable: true }) usagePaceStatus: 'ABOVE' | 'ON_PACE' | 'BELOW' | null;
  @ApiProperty({ type: Number, nullable: true, description: 'DOI gộp = Σ khả dụng ÷ Σ tiêu hao/ngày (dòng có tiêu hao/ngày > 0)' }) doi: number | null;
  @ApiProperty({ type: String, nullable: true, description: 'Ngày chốt + phần nguyên DOI gộp' }) stockoutDate: string | null;
  @ApiProperty({ type: Number, nullable: true, description: 'Ngày được bảo vệ gộp = (Σ khả dụng + Σ đi đường + Σ PO) ÷ Σ tiêu hao/ngày' }) coverDoi: number | null;
  @ApiProperty({ type: String, nullable: true, description: 'Ngày chốt + phần nguyên số ngày được bảo vệ gộp (AC-POS-01.75)' }) coverStockoutDate: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Đặt muộn nhất sớm nhất trong các dòng' }) earliestOrderByDate: string | null;
  @ApiProperty({ type: String, nullable: true, description: 'Hàng về trước sớm nhất trong các dòng' }) earliestNeedByDate: string | null;
}
