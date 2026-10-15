// Tách số phát sinh của một ngày chốt từ số lũy kế đầu tháng (MTD) của file Inventory Movement (BR-15a).
// Số một ngày = MTD tại C − MTD tại ngày chốt liền trước cùng tháng; không có ngày chốt trước cùng tháng
// thì số của ngày = chính số MTD (đúng khi C là ngày chốt đầu tiên của tháng). Hàm thuần.

/** Các đại lượng phát sinh trong kỳ (không gồm tồn đầu, tồn cuối). */
export interface MovementFlows {
  receive: number;
  wipIssue: number;
  transferIn: number;
  transferOut: number;
  adjust: number;
}

export interface MtdSnapshot {
  /** Ngày chốt, YYYY-MM-DD. */
  snapshotDate: string;
  mtd: MovementFlows;
}

export interface DailyMovement {
  flows: MovementFlows;
  /**
   * DIFF: hiệu với ngày chốt trước cùng tháng.
   * MTD: không có ngày chốt trước cùng tháng → lấy nguyên MTD. Nếu C không phải ngày chốt đầu tiên của tháng
   * (ví dụ thiếu file của ngày trước) thì số này gộp nhiều ngày; nơi gọi quyết định cách dùng (Q-017).
   */
  basis: 'DIFF' | 'MTD';
}

const month = (iso: string) => iso.slice(0, 7);

export function dailyMovement(today: MtdSnapshot, previous: MtdSnapshot | null): DailyMovement {
  if (!previous || month(previous.snapshotDate) !== month(today.snapshotDate)) {
    return { flows: { ...today.mtd }, basis: 'MTD' };
  }
  if (previous.snapshotDate >= today.snapshotDate) {
    throw new RangeError(`Ngày chốt trước (${previous.snapshotDate}) phải nhỏ hơn ngày chốt (${today.snapshotDate})`);
  }
  const t = today.mtd;
  const p = previous.mtd;
  return {
    flows: {
      receive: t.receive - p.receive,
      wipIssue: t.wipIssue - p.wipIssue,
      transferIn: t.transferIn - p.transferIn,
      transferOut: t.transferOut - p.transferOut,
      adjust: t.adjust - p.adjust,
    },
    basis: 'DIFF',
  };
}
