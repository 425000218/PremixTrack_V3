// Use case dùng chung: nạp dữ liệu thô của ngày chốt và tính từng cặp bằng domain (calculatePosition) cho người dùng này.
// Bảng vị thế (GET /position) và Bảng điều khiển (GET /dashboard/summary) cùng gọi đây để hai màn hình luôn cùng số (G3, DEC-04).
// Phạm vi nhà máy (G5): nhà máy ngoài phạm vi → 403; ASSIGNED chỉ nhận dòng nhà máy được gán (SP lọc theo tài khoản, service lọc lại).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { SystemConfig } from '../../master-data/domain/thresholds.js';
import { plannedTransferTotalKg, projectStock } from '../domain/projectStock.js';
import { sourceShortage28Kg } from '../domain/sourceShortage28.js';
import { POSITION_REPOSITORY, type LastSupplier, type PositionRepository } from '../ports.js';
import { projectionInputOf, scheduleOf, suggestionBaseOf, type PositionSchedule } from './pair-projection.js';
import { buildPosition, type PositionRow } from './position-row.js';
import { resolveSnapshotDate } from './resolve-snapshot-date.js';

export const FACTORY_OUT_OF_SCOPE = 'Nhà máy ngoài phạm vi được giao';

export interface LoadPositionRowsInput {
  user: AuthUser;
  /** Bỏ trống → ngày chốt mới nhất. */
  snapshotDate?: string;
  factoryId?: number;
  /** Chỉ một nguyên liệu (đề xuất nguồn điều chuyển cần cùng nguyên liệu ở mọi nhà máy, F09). */
  materialId?: number;
  /** true: chạy thêm dự phóng 28 ngày cho từng cặp để có mốc cần hàng về trước, đặt muộn nhất (bảng vị thế). Bảng điều khiển không cần. */
  withSchedule?: boolean;
  /** true: tính thêm số "Thiếu nguồn 28 ngày" của từng cặp (chỉ Gợi ý mua cần, Q-132). */
  withSourceShortage?: boolean;
}

export interface LoadedPositionRows {
  snapshotDate: string;
  rows: PositionRow[];
  /** Mốc dự phóng của từng cặp, khóa `${factoryId}|${materialId}`; có khi input.withSchedule. */
  schedules: ReadonlyMap<string, PositionSchedule>;
  /** "Thiếu nguồn 28 ngày" (kg nguyên), khóa `${factoryId}|${materialId}`; null = không thiếu; có khi input.withSourceShortage (Q-132). */
  sourceShortages: ReadonlyMap<string, number | null>;
  /** Cấu hình chung (CriticalDays, WarningDays...) dùng tính ở ngày chốt này: gợi ý mua (F08) dùng lại, không đọc lần hai. */
  config: SystemConfig;
  /** NCC của dòng PO Pending gần nhất của từng cặp, khóa `${factoryId}|${materialId}` (BR-27d); null khi cặp chưa có. */
  lastSuppliers: ReadonlyMap<string, LastSupplier | null>;
  /** Tổng đề nghị điều chuyển SENT đến từng cặp, khóa `${factoryId}|${materialId}` (BR-62); thiếu khóa = 0. */
  transferInbound: ReadonlyMap<string, number>;
  /** Tổng TO Created có ngày xuất dự kiến ĐẾN từng cặp (BR-25a, BR-69); thiếu khóa = 0. */
  plannedTransferIn: ReadonlyMap<string, number>;
  /** Tổng TO Created có ngày xuất dự kiến ĐI TỪ từng cặp (BR-60, BR-69); thiếu khóa = 0. */
  plannedTransferOut: ReadonlyMap<string, number>;
}

export const pairKey = (factoryId: number, materialId: number) => `${factoryId}|${materialId}`;

@Injectable()
export class LoadPositionRowsService {
  constructor(
    @Inject(POSITION_REPOSITORY) private readonly positions: PositionRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  /** null khi chưa nạp ngày chốt nào và người gọi không chỉ định ngày (để Bảng điều khiển báo "trống" thay vì lỗi). */
  async execute(input: LoadPositionRowsInput): Promise<LoadedPositionRows | null> {
    const { user } = input;
    if (input.factoryId !== undefined && !canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const dates = await this.positions.listSnapshotDates();
    if (input.snapshotDate === undefined && dates.length === 0) return null;
    const snapshotDate = resolveSnapshotDate(dates, input.snapshotDate);
    const scope = factoryScope(user);
    const snapshot = await this.positions.loadSnapshot(snapshotDate, {
      factoryId: input.factoryId,
      materialId: input.materialId,
      onlyUserId: scope === null ? null : user.userId,
    });

    const today = this.clock.today();
    const visible = snapshot.pairs.filter((p) => canAccessFactory(user, p.factoryId));
    const rows = visible.map((p) => buildPosition(snapshotDate, today, snapshot, p).row);
    const lastSuppliers = new Map(visible.map((p) => [pairKey(p.factoryId, p.materialId), p.lastSupplier] as const));
    const transferInbound = new Map(visible.map((p) => [pairKey(p.factoryId, p.materialId), p.transferInboundKg] as const));
    const plannedTransferIn = new Map(visible.map((p) => [pairKey(p.factoryId, p.materialId), plannedTransferTotalKg(p.plannedTransfers, 'IN')] as const));
    const plannedTransferOut = new Map(visible.map((p) => [pairKey(p.factoryId, p.materialId), plannedTransferTotalKg(p.plannedTransfers, 'OUT')] as const));
    const schedules = new Map<string, PositionSchedule>();
    if (input.withSchedule) {
      visible.forEach((p, i) => schedules.set(pairKey(p.factoryId, p.materialId), scheduleOf(projectStock(projectionInputOf(snapshotDate, snapshot.config, p, rows[i])))));
    }
    const sourceShortages = new Map<string, number | null>();
    if (input.withSourceShortage) {
      visible.forEach((p, i) => sourceShortages.set(pairKey(p.factoryId, p.materialId), sourceShortage28Kg(suggestionBaseOf(snapshotDate, snapshot.config, p, rows[i]))));
    }
    return { snapshotDate, rows, schedules, sourceShortages, config: snapshot.config, lastSuppliers, transferInbound, plannedTransferIn, plannedTransferOut };
  }
}
