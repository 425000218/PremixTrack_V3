// Xem trước khi chuyển K kg (US-SUP-15, BR-83): tồn, số ngày, ngày hết hàng và mức của kho cho và kho nhận, hiện tại và sau khi chuyển.
// Hàm thuần, không tự có công thức: "còn lại" của kho cho là `remainingAfterKg` (BR-73), số ngày và mức là `stockDays` (BR-09, BR-10, BR-11).
// Chỉ để xem: không giữ chỗ, lúc tạo server kiểm lại theo BR-72, BR-73.
import type { Thresholds } from '../../master-data/domain/thresholds.js';
import { stockDays, type AlertLevel } from '../../position/domain/calculatePosition.js';
import { remainingAfterKg } from './manualTransfer.js';
import type { DonorFacts } from './transferSuggestion.js';

/** Sự thật của một kho kèm ngưỡng hiệu lực (BR-12a) để xếp mức cho một lượng kg bất kỳ. */
export type PreviewFacts = DonorFacts & { thresholds: Thresholds };

export interface PreviewStock {
  kg: number;
  /** 1 chữ số lẻ; null khi NO_DEMAND. */
  doi: number | null;
  stockoutDate: string | null;
  level: AlertLevel;
}

export interface PreviewFactory {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  /** null = không có số tồn ở ngày chốt ("chưa có tồn"). */
  current: PreviewStock | null;
  after: PreviewStock;
}

export interface PreviewDonor extends PreviewFactory {
  sentOutKg: number;
  plannedOutKg: number;
  /** Lượng đã hứa chuyển trước đó = đề nghị SENT đi + TO Created đi, đã trừ trong `after`. */
  committedKg: number;
}

export interface TransferPreview {
  donor: PreviewDonor;
  receiver: PreviewFactory;
}

/** Số trả ra API: tối đa 2 chữ số lẻ (cùng quy ước manualTransfer). */
const shown = (kg: number) => Math.round(kg * 100) / 100;

function stockOf(snapshotDate: string, kg: number, facts: PreviewFacts): PreviewStock {
  const { doi, stockoutDate, level } = stockDays(snapshotDate, kg, facts.dailyKgExact, facts.thresholds);
  return { kg: shown(kg), doi, stockoutDate, level };
}

const factoryOf = (snapshotDate: string, facts: PreviewFacts, afterKg: number): PreviewFactory => ({
  factoryId: facts.factoryId,
  factoryCode: facts.factoryCode,
  factoryName: facts.factoryName,
  current: facts.hasStock ? stockOf(snapshotDate, facts.availableKg, facts) : null,
  after: stockOf(snapshotDate, afterKg, facts),
});

/** `kg` đã được kiểm không vượt trần của kho cho (BR-72). Kho nhận R = tồn khả dụng + K, không cộng nguồn khác (BR-83). */
export function previewTransfer(snapshotDate: string, donor: PreviewFacts, receiver: PreviewFacts, kg: number): TransferPreview {
  return {
    donor: {
      ...factoryOf(snapshotDate, donor, remainingAfterKg(donor, kg)),
      sentOutKg: shown(donor.sentOutKg),
      plannedOutKg: shown(donor.plannedOutKg),
      committedKg: shown(donor.sentOutKg + donor.plannedOutKg),
    },
    receiver: factoryOf(snapshotDate, receiver, (receiver.hasStock ? receiver.availableKg : 0) + kg),
  };
}
