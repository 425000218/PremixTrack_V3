// DTO của GET /dashboard/summary (F05). Chỉ đọc: không có DTO ghi.
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { MATERIAL_GROUPS, type MaterialGroup } from '../../master-data/ports.js';
import { ALERT_LEVELS } from '../../position/domain/calculatePosition.js';
import { POSITION_FLAGS } from '../../position/dto/position.dto.js';
import { LATEST_IMPORT_TYPES } from '../ports.js';

const trimmed = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export class DashboardQueryDto {
  @ApiPropertyOptional({ format: 'date', description: 'Ngày chốt YYYY-MM-DD; bỏ trống = ngày mới nhất đã nạp. Ngày chưa nạp → 404' })
  @IsOptional()
  @IsDateString({ strict: true }, { message: 'snapshotDate phải là ngày YYYY-MM-DD' })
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
}

export class LevelCountsView {
  @ApiProperty() CRITICAL: number;
  @ApiProperty() WARNING: number;
  @ApiProperty() OVERSTOCK: number;
  @ApiProperty() BALANCED: number;
  @ApiProperty() NO_DEMAND: number;
}

export class BlockedSummaryView {
  @ApiProperty({ description: 'Số cặp có lượng khóa hiệu lực > 0 tại ngày chốt (BR-04)' }) pairs: number;
  @ApiProperty({ description: 'Tổng kg khóa. Q-017: không có "tỷ lệ hàng bị khóa"' }) kg: number;
}

export class LevelSummaryView {
  @ApiProperty({ description: 'Số cặp sau khi lọc = tổng các mức' }) total: number;
  @ApiProperty({ type: LevelCountsView, description: 'Đủ 5 mức, mức không có cặp là 0' }) byLevel: LevelCountsView;
  @ApiProperty({ description: 'Số cặp có ít nhất một cờ dữ liệu (không đếm cờ chỉ để biết)' }) pairsWithWarnings: number;
  @ApiProperty({ type: 'object', additionalProperties: { type: 'number' }, description: 'Số cặp theo từng cờ có xuất hiện' }) byWarning: Record<string, number>;
  @ApiProperty({ type: BlockedSummaryView }) blocked: BlockedSummaryView;
}

export class MatrixFactoryView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty({ type: String, nullable: true }) factoryName: string | null;
}

export class MatrixMaterialView {
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty() category: string;
  @ApiProperty({ enum: MATERIAL_GROUPS }) materialGroup: string;
  @ApiProperty({ enum: ALERT_LEVELS, description: 'Mức nặng nhất của NL trên các nhà máy đang hiện; dòng nặng nhất lên trước' }) worstLevel: string;
}

export class MatrixCellView {
  @ApiProperty() factoryId: number;
  @ApiProperty() materialId: number;
  @ApiProperty({ enum: ALERT_LEVELS }) level: string;
  @ApiProperty({ type: Number, nullable: true, description: 'Lấy nguyên từ bảng vị thế; null khi NO_DEMAND' }) doi: number | null;
  @ApiProperty({ enum: POSITION_FLAGS, isArray: true }) dataWarnings: string[];
}

export class DashboardMatrixView {
  @ApiProperty({ type: [MatrixFactoryView], description: 'Cột: nhà máy (NM)' }) factories: MatrixFactoryView[];
  @ApiProperty({ type: [MatrixMaterialView], description: 'Dòng: nguyên liệu (NL)' }) materials: MatrixMaterialView[];
  @ApiProperty({ type: [MatrixCellView], description: 'Một ô cho mỗi cặp đang theo dõi; cặp không có ô = không theo dõi' }) cells: MatrixCellView[];
}

export class UrgentPairView {
  @ApiProperty() factoryId: number;
  @ApiProperty() factoryCode: string;
  @ApiProperty() materialId: number;
  @ApiProperty() materialCode: string;
  @ApiProperty() materialName: string;
  @ApiProperty({ enum: ['CRITICAL', 'WARNING'] }) level: string;
  @ApiProperty({ type: Number, nullable: true, description: 'Lấy nguyên từ bảng vị thế' }) doi: number | null;
  @ApiProperty({ enum: POSITION_FLAGS, isArray: true }) dataWarnings: string[];
}

export class UrgentLevelCountsView {
  @ApiProperty() CRITICAL: number;
  @ApiProperty() WARNING: number;
}

export class UrgentPairsView {
  @ApiProperty({ type: [UrgentPairView], description: 'Nguy cấp trước Cảnh báo; trong mỗi mức DOI tăng dần (null cuối); tối đa 30 cặp' }) items: UrgentPairView[];
  @ApiProperty({ description: 'Tổng số cặp Nguy cấp + Cảnh báo trước khi cắt' }) total: number;
  @ApiProperty({ type: UrgentLevelCountsView }) byLevel: UrgentLevelCountsView;
}

export class LevelShareView {
  @ApiProperty({ enum: ALERT_LEVELS }) level: string;
  @ApiProperty() count: number;
  @ApiProperty({ description: 'Số nguyên 0 → 100; tổng các mức = 100 khi có cặp (phần dư lớn nhất), 0 khi không có cặp' }) percent: number;
}

export class LatestImportItemView {
  @ApiProperty({ enum: LATEST_IMPORT_TYPES }) batchType: string;
  @ApiProperty({ type: String, format: 'date', nullable: true, description: 'FORECAST: ngày lập version mới nhất' }) latestSnapshotDate: string | null;
  @ApiProperty({ type: String, format: 'date-time', nullable: true }) lastImportedAt: string | null;
}

export class DashboardSummaryView {
  @ApiProperty({ description: 'false: chưa nạp ngày chốt nào (trạng thái trống)' }) hasData: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true }) snapshotDate: string | null;
  @ApiProperty({ type: LevelSummaryView }) summary: LevelSummaryView;
  @ApiProperty({ type: DashboardMatrixView }) matrix: DashboardMatrixView;
  @ApiProperty({ type: UrgentPairsView }) urgentPairs: UrgentPairsView;
  @ApiProperty({ type: [LevelShareView], description: 'Đủ 5 mức theo thứ tự nặng → nhẹ' }) levelShares: LevelShareView[];
  @ApiProperty({ type: [LatestImportItemView], description: 'Đủ 6 loại file; loại chưa nạp có hai trường null' }) latestImports: LatestImportItemView[];
}
