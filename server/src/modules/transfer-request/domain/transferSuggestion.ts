// Đề xuất nguồn điều chuyển (F09, US-SUP-13; BR-60, BR-61): NƠI DUY NHẤT tính lượng dư của nhà máy cho và đề xuất (G3, G4).
// Hàm thuần: tồn khả dụng (BR-03), tiêu hao/ngày (BR-08), ngưỡng Cảnh báo hiệu lực và mức do domain của `position` đã tính (calculatePosition,
// resolveThresholds), ở đây chỉ nhận kết quả đó; lượng thiếu của nhà máy nhận là gợi ý mua BR-25a sau BR-62 (suggestPurchaseQty), cũng truyền vào.
import type { AlertLevel } from '../../position/domain/calculatePosition.js';

/** Sự thật về cặp (nhà máy cho D, nguyên liệu M) tại ngày chốt C. */
export interface DonorFacts {
  factoryId: number;
  factoryCode: string;
  factoryName: string | null;
  /** Cặp có dòng On Hand ở ngày chốt (BR-15c); false = không có số tồn → không là nguồn. */
  hasStock: boolean;
  level: AlertLevel;
  /** Tồn khả dụng của D (BR-03). */
  availableKg: number;
  /** Tiêu hao/ngày của D chưa làm tròn (BR-08). */
  dailyKgExact: number;
  /** Số ngày Cảnh báo HIỆU LỰC của cặp D, kể cả ghi đè (BR-12a). */
  warningDays: number;
  /** Tổng đề nghị điều chuyển SENT ĐI TỪ cặp D (BR-60). */
  sentOutKg: number;
  /** Tổng TO Created có ngày xuất dự kiến ĐI TỪ cặp D (BR-60 sửa bởi BR-69): lượng đã giữ chỗ không được trả lại khi đề nghị thành MATCHED. */
  plannedOutKg: number;
}

/** BR-60: chỉ xét cặp D có số tồn ở ngày chốt, khác nhà máy nhận, không ở mức NO_DEMAND (Q-079). Cặp đang theo dõi do nơi nạp dữ liệu bảo đảm. */
export function isEligibleDonor(donor: DonorFacts, receiverFactoryId: number): boolean {
  return donor.hasStock && donor.factoryId !== receiverFactoryId && donor.level !== 'NO_DEMAND';
}

/**
 * BR-60: dư(D) = max(0, tồn khả dụng − số ngày Cảnh báo hiệu lực × tiêu hao/ngày − tổng đề nghị SENT đi từ D − TO Created đi từ D), lấy phần nguyên kg.
 * Không cộng PO chưa giao hay hàng đang đi đường. Gom 6 chữ số trước khi lấy phần nguyên để sai số dấu phẩy động không biến 3.500 thành 3.499.
 */
export function donorSurplusKg(donor: DonorFacts): number {
  const raw = donor.availableKg - donor.warningDays * donor.dailyKgExact - donor.sentOutKg - donor.plannedOutKg;
  return Math.max(0, Math.floor(Math.round(raw * 1e6) / 1e6));
}

/** Một dòng đề xuất: nhà máy cho + lượng dư + lượng đề xuất. */
export interface TransferSuggestionLine {
  fromFactoryId: number;
  fromFactoryCode: string;
  fromFactoryName: string | null;
  /** dư(D), BR-60. */
  surplusKg: number;
  /** min(thiếu(R), dư(D)), BR-61; luôn > 0. */
  suggestedKg: number;
  level: AlertLevel;
  availableKg: number;
  dailyKg: number;
  warningDays: number;
}

/** dư của MỌI nhà máy cho đủ điều kiện (kể cả 0), xếp dư giảm dần, cùng dư thì mã nhà máy. Tạo đề nghị dùng để kiểm lại (BR-63). */
export function donorSurpluses(donors: readonly DonorFacts[], receiverFactoryId: number): { donor: DonorFacts; surplusKg: number }[] {
  return donors
    .filter((d) => isEligibleDonor(d, receiverFactoryId))
    .map((donor) => ({ donor, surplusKg: donorSurplusKg(donor) }))
    .sort((a, b) => b.surplusKg - a.surplusKg || a.donor.factoryCode.localeCompare(b.donor.factoryCode, 'vi'));
}

/**
 * BR-61: đề xuất từ D sang R = min(thiếu(R), dư(D)); bằng 0 thì không hiện. Mỗi nhà máy cho một dòng độc lập, dư lớn xếp trước;
 * không chia lượng tối ưu giữa các nguồn (đặc tả 2.3). `shortageKg` = gợi ý mua BR-25a của cặp R sau BR-62.
 */
export function suggestTransfers(input: { receiverFactoryId: number; shortageKg: number; donors: readonly DonorFacts[] }): TransferSuggestionLine[] {
  const lines: TransferSuggestionLine[] = [];
  for (const { donor, surplusKg } of donorSurpluses(input.donors, input.receiverFactoryId)) {
    const suggestedKg = Math.min(Math.max(0, input.shortageKg), surplusKg);
    if (suggestedKg <= 0) continue;
    lines.push({
      fromFactoryId: donor.factoryId,
      fromFactoryCode: donor.factoryCode,
      fromFactoryName: donor.factoryName,
      surplusKg,
      suggestedKg,
      level: donor.level,
      availableKg: donor.availableKg,
      dailyKg: Math.round(donor.dailyKgExact * 100) / 100,
      warningDays: donor.warningDays,
    });
  }
  return lines;
}
