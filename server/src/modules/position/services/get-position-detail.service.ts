// Use case: chi tiết một cặp (US-POS-01, AC-POS-01.3): thành phần tính, ngưỡng đang áp dụng, dòng PO (tuổi, trễ hạn nhận),
// TO đi đường, lệnh khóa, phiếu nhận sau C. Số liệu tính bằng CÙNG hàm với bảng vị thế (position-row.ts).
// Dự phóng tồn 28 ngày (F04c, BR-34): domain/projectStock với đầu vào ráp ở pair-projection.ts (cùng đường tính với đề xuất lịch).
import { Inject, Injectable } from '@nestjs/common';
import { ForbiddenError, NotFoundError } from '../../../common/errors.js';
import { AppClock } from '../../../common/time/app-clock.js';
import { canAccessFactory, factoryScope, type AuthUser } from '../../auth/domain/AuthUser.js';
import type { PoAgeReference } from '../../master-data/domain/thresholds.js';
import { pendingTransferItems, type PendingTransferItem } from '../domain/pendingTransfer.js';
import { isPoLateReceipt, lineAge, poAgeRefDate, type PoAge } from '../domain/poAge.js';
import { projectStock, type ProjectionResult } from '../domain/projectStock.js';
import { POSITION_REPOSITORY, type BlockLine, type PoLine, type PositionRepository, type ReceiptAfterLine, type TransitLine } from '../ports.js';
import { FACTORY_OUT_OF_SCOPE } from './list-position.service.js';
import { buildPosition, type PositionRow } from './position-row.js';
import { projectionInputOf } from './pair-projection.js';
import { resolveSnapshotDate } from './resolve-snapshot-date.js';

export const PAIR_NOT_FOUND = 'Cặp nhà máy – nguyên liệu không có hoặc không được theo dõi';

/** Số sửa tay đang áp dụng tại C (BR-05b). */
export interface DemandOverrideInEffect {
  overrideId: number;
  periodMonth: string;
  demandKg: number;
  effectiveDate: string;
  reason: string;
  createdBy: string;
  createdAt: string;
}

export interface PoLineDetail extends PoLine {
  /** Tuổi PO tính tới mốc cấu hình (BR-19c); null khi dòng không ghi ngày tạo. */
  age: PoAge | null;
  /** BR-19c: tô đỏ dòng trễ hạn nhận. */
  lateReceipt: boolean;
}

/** NCC mặc định của cặp (BR-27d) để điền sẵn "PO bổ sung sau" và đề nghị mua; chỉ id và tên, không lead time. */
export interface DefaultSupplier {
  supplierId: number;
  supplierCode: string;
  supplierName: string;
  supplierShortName: string | null;
}

export interface PositionDetail {
  snapshotDate: string;
  position: PositionRow & { demandOverride: DemandOverrideInEffect | null };
  /** Mốc và ngưỡng đã dùng để tính tuổi PO (BR-19c). */
  /** Dự phóng tồn 28 ngày hai tầng (BR-34, BR-34a); null khi không có nhu cầu (NO_DEMAND). Chỉ hiển thị, không xếp mức (BR-10). */
  projection: ProjectionResult | null;
  poAgeBasis: { reference: PoAgeReference; refDate: string; lateMonths: number };
  lines: {
    purchaseOrders: PoLineDetail[];
    inTransit: TransitLine[];
    blocks: BlockLine[];
    receiptsAfter: ReceiptAfterLine[];
    /** BR-81: TO chờ xuất, chờ về của cặp; rỗng ở ngày chốt không phải mới nhất. */
    pendingTransfers: PendingTransferItem[];
  };
  /**
   * NCC mặc định của cặp (BR-27d) cho hộp "Thêm lịch giao" và "Tạo đề nghị mua" ở chi tiết cặp (chủ dự án duyệt 02/12/2026): hiện là MỨC ĐẦU
   * của BR-27d, NCC dòng PO Pending gần nhất tính đến C (cùng nguồn với NCC điền sẵn của Gợi ý mua); null khi cặp chưa có dòng PO nào.
   * Ba mức sau (phiếu nhận, kế hoạch giao, đề nghị mua) chưa có ở SP nào (Q-134).
   */
  defaultSupplier: DefaultSupplier | null;
}

export interface GetPositionDetailInput {
  user: AuthUser;
  snapshotDate?: string;
  factoryId: number;
  materialId: number;
}

@Injectable()
export class GetPositionDetailService {
  constructor(
    @Inject(POSITION_REPOSITORY) private readonly positions: PositionRepository,
    @Inject(AppClock) private readonly clock: AppClock,
  ) {}

  async execute(input: GetPositionDetailInput): Promise<PositionDetail> {
    const { user } = input;
    if (!canAccessFactory(user, input.factoryId)) throw new ForbiddenError(FACTORY_OUT_OF_SCOPE);

    const dates = await this.positions.listSnapshotDates();
    const snapshotDate = resolveSnapshotDate(dates, input.snapshotDate);
    const isLatest = snapshotDate === dates[0];
    const scope = factoryScope(user);
    const snapshot = await this.positions.loadSnapshot(snapshotDate, {
      factoryId: input.factoryId,
      materialId: input.materialId,
      onlyUserId: scope === null ? null : user.userId,
    });
    const pair = snapshot.pairs.find((p) => p.factoryId === input.factoryId && p.materialId === input.materialId);
    if (!pair) throw new NotFoundError(PAIR_NOT_FOUND);

    const today = this.clock.today();
    const { row, demandOverride } = buildPosition(snapshotDate, today, snapshot, pair, isLatest);
    const { config } = snapshot;
    const refDate = poAgeRefDate(config, snapshotDate, today);
    return {
      snapshotDate,
      position: {
        ...row,
        demandOverride: demandOverride && {
          overrideId: demandOverride.overrideId,
          periodMonth: demandOverride.periodMonth,
          demandKg: demandOverride.demandKg,
          effectiveDate: demandOverride.effectiveDate,
          reason: demandOverride.reason,
          createdBy: demandOverride.createdBy,
          createdAt: demandOverride.createdAt,
        },
      },
      projection: projectStock(projectionInputOf(snapshotDate, config, pair, row)),
      poAgeBasis: { reference: config.poAgeReference, refDate, lateMonths: config.poLateMonths },
      lines: {
        purchaseOrders: pair.purchaseOrders.map((o) => ({ ...o, age: lineAge(o, refDate), lateReceipt: isPoLateReceipt(o, refDate, config.poLateMonths) })),
        inTransit: pair.transit,
        blocks: pair.blocks,
        receiptsAfter: pair.receiptsAfter,
        pendingTransfers: isLatest ? pendingTransferItems(today, pair.plannedTransfers) : [],
      },
      defaultSupplier: pair.lastSupplier && {
        supplierId: pair.lastSupplier.supplierId,
        supplierCode: pair.lastSupplier.supplierCode,
        supplierName: pair.lastSupplier.supplierName,
        supplierShortName: pair.lastSupplier.supplierShortName,
      },
    };
  }
}
