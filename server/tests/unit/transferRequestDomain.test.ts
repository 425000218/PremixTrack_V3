// Domain của F09 Đề nghị điều chuyển (G4: đáp án tính tay): lượng dư BR-60, thiếu và đề xuất BR-61, mã BR-63, ngày cần BR-64, chuyển trạng thái BR-63,
// gợi ý khớp TO BR-65. Mọi số là kg nguyên tính tay trong chú thích từng ca.
import { describe, expect, it } from 'vitest';
import { selectMatchCandidates, type MatchLineFacts } from '../../src/modules/transfer-request/domain/matchCandidates.js';
import {
  canChangeStatus,
  checkAgainstSurplus,
  codePrefix,
  defaultNeedByDate,
  generateRequestCode,
  nextSequence,
  parseCreateBody,
  parseStatusBody,
} from '../../src/modules/transfer-request/domain/requestRules.js';
import { donorSurplusKg, donorSurpluses, isEligibleDonor, suggestTransfers, type DonorFacts } from '../../src/modules/transfer-request/domain/transferSuggestion.js';

const TODAY = '2026-11-16';

/** Nhà máy cho: tồn khả dụng 5.000, tiêu hao 100 kg/ngày, ngưỡng Cảnh báo 15 ngày → dư 5.000 − 1.500 = 3.500 (AC-SUP-13.1). */
const donor = (over: Partial<DonorFacts> = {}): DonorFacts => ({
  factoryId: 2,
  factoryCode: 'BD',
  factoryName: 'Bình Dương',
  hasStock: true,
  level: 'OVERSTOCK',
  availableKg: 5000,
  dailyKgExact: 100,
  warningDays: 15,
  sentOutKg: 0,
  plannedOutKg: 0,
  ...over,
});
const RECEIVER = 1;

describe('donorSurplusKg (BR-60)', () => {
  it('AC-SUP-13.1: tồn 5.000, 100 kg/ngày, Cảnh báo 15 ngày → 5.000 − 15 × 100 = 3.500', () => {
    expect(donorSurplusKg(donor())).toBe(3500);
  });

  it('AC-SUP-13.2: tồn 1.800 → 1.800 − 1.500 = 300; đúng 1.500 → 0; dưới 1.500 → 0 (không âm)', () => {
    expect(donorSurplusKg(donor({ availableKg: 1800 }))).toBe(300);
    expect(donorSurplusKg(donor({ availableKg: 1500 }))).toBe(0);
    expect(donorSurplusKg(donor({ availableKg: 1000 }))).toBe(0);
    expect(donorSurplusKg(donor({ availableKg: 0 }))).toBe(0);
  });

  it('AC-SUP-13.5: đề nghị SENT đi từ D trừ vào dư — 3.500 − 600 = 2.900; trừ quá dư → 0', () => {
    expect(donorSurplusKg(donor({ sentOutKg: 600 }))).toBe(2900);
    expect(donorSurplusKg(donor({ sentOutKg: 3500 }))).toBe(0);
    expect(donorSurplusKg(donor({ sentOutKg: 9000 }))).toBe(0);
  });

  it('ngưỡng hiệu lực kể cả ghi đè: Cảnh báo 20 ngày → 5.000 − 2.000 = 3.000; Cảnh báo 10 ngày → 4.000', () => {
    expect(donorSurplusKg(donor({ warningDays: 20 }))).toBe(3000);
    expect(donorSurplusKg(donor({ warningDays: 10 }))).toBe(4000);
  });

  it('lấy phần nguyên kg (cắt xuống): 1.000 − 15 × 10,5 = 842,5 → 842', () => {
    expect(donorSurplusKg(donor({ availableKg: 1000, dailyKgExact: 10.5 }))).toBe(842);
  });

  it('sai số dấu phẩy động không làm tụt 1 kg: tiêu hao 33,333333333 × 15 = 499,999999995 → 5.000 − đó = 4.500,000000005 → 4.500', () => {
    expect(donorSurplusKg(donor({ dailyKgExact: 33.333333333 }))).toBe(4500);
    // 15 × 33,4 = 501 → 4.499
    expect(donorSurplusKg(donor({ dailyKgExact: 33.4 }))).toBe(4499);
  });
});

describe('isEligibleDonor (BR-60, Q-079)', () => {
  it('AC-SUP-13.2: NO_DEMAND không là nguồn; không có số tồn ở ngày chốt không là nguồn; cùng nhà máy nhận không là nguồn', () => {
    expect(isEligibleDonor(donor(), RECEIVER)).toBe(true);
    expect(isEligibleDonor(donor({ level: 'NO_DEMAND' }), RECEIVER)).toBe(false);
    expect(isEligibleDonor(donor({ hasStock: false }), RECEIVER)).toBe(false);
    expect(isEligibleDonor(donor({ factoryId: RECEIVER }), RECEIVER)).toBe(false);
  });

  it('mọi mức khác NO_DEMAND đều xét (CRITICAL, WARNING, BALANCED, OVERSTOCK) — dư tính theo công thức, không theo mức', () => {
    for (const level of ['CRITICAL', 'WARNING', 'BALANCED', 'OVERSTOCK'] as const) expect(isEligibleDonor(donor({ level }), RECEIVER)).toBe(true);
  });
});

describe('suggestTransfers (BR-61)', () => {
  it('AC-SUP-13.1: thiếu 1.000, dư 3.500 → một dòng "BD → nhận: 1.000" (min)', () => {
    const lines = suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 1000, donors: [donor()] });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ fromFactoryId: 2, fromFactoryCode: 'BD', surplusKg: 3500, suggestedKg: 1000, level: 'OVERSTOCK', availableKg: 5000, dailyKg: 100, warningDays: 15 });
  });

  it('AC-SUP-13.2: D tồn 1.800 → dòng ghi 300 kg; D 1.500 kg trở xuống → không có dòng; D ở NO_DEMAND → không có dòng', () => {
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 1000, donors: [donor({ availableKg: 1800 })] })[0]).toMatchObject({ surplusKg: 300, suggestedKg: 300 });
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 1000, donors: [donor({ availableKg: 1500 })] })).toEqual([]);
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 1000, donors: [donor({ level: 'NO_DEMAND', availableKg: 9000 })] })).toEqual([]);
  });

  it('AC-SUP-13.2: hai nhà máy cho → hai dòng độc lập, dư lớn xếp trước, mỗi dòng min(thiếu, dư của chính nó)', () => {
    const a = donor({ factoryId: 2, factoryCode: 'BD', availableKg: 3500 }); // dư 3.500 − 1.500 = 2.000
    const b = donor({ factoryId: 3, factoryCode: 'DN', availableKg: 5000 }); // dư 3.500
    const lines = suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 2500, donors: [a, b] });
    expect(lines.map((l) => [l.fromFactoryCode, l.surplusKg, l.suggestedKg])).toEqual([
      ['DN', 3500, 2500], // min(2.500, 3.500)
      ['BD', 2000, 2000], // min(2.500, 2.000): không trừ phần DN đã cho (đặc tả 2.3: không chia tối ưu)
    ]);
  });

  it('cùng dư thì xếp theo mã nhà máy', () => {
    const lines = suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 100, donors: [donor({ factoryId: 4, factoryCode: 'HG' }), donor({ factoryId: 3, factoryCode: 'DN' })] });
    expect(lines.map((l) => l.fromFactoryCode)).toEqual(['DN', 'HG']);
  });

  it('AC-SUP-13.5: gợi ý mua 1.000, đã có đề nghị đến 600 → thiếu còn 400 → đề xuất tối đa 400 (thiếu do suggestPurchaseQty đã trừ BR-62)', () => {
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 400, donors: [donor()] })[0].suggestedKg).toBe(400);
    // hủy đề nghị → thiếu về 1.000
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 1000, donors: [donor()] })[0].suggestedKg).toBe(1000);
  });

  it('thiếu bằng 0 (hoặc âm) → không dòng nào; nhà máy nhận không tự là nguồn của chính nó', () => {
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 0, donors: [donor()] })).toEqual([]);
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: -5, donors: [donor()] })).toEqual([]);
    expect(suggestTransfers({ receiverFactoryId: RECEIVER, shortageKg: 1000, donors: [donor({ factoryId: RECEIVER })] })).toEqual([]);
  });

  it('donorSurpluses giữ cả nhà máy dư 0 (tạo đề nghị cần biết dư của nhà máy cho để báo kg tối đa), bỏ nhà máy không đủ điều kiện', () => {
    const list = donorSurpluses([donor({ factoryId: 2, availableKg: 1000 }), donor({ factoryId: 3, factoryCode: 'DN', level: 'NO_DEMAND' }), donor({ factoryId: 4, factoryCode: 'HG' })], RECEIVER);
    expect(list.map((x) => [x.donor.factoryId, x.surplusKg])).toEqual([
      [4, 3500],
      [2, 0],
    ]);
  });
});

describe('mã và ngày cần (BR-63, BR-64)', () => {
  it('AC-SUP-13.3: mã TR + yyMMdd + - + số thứ tự ≥ 3 chữ số', () => {
    expect(codePrefix('2026-11-16')).toBe('TR261116-');
    expect(generateRequestCode('2026-11-16', 1)).toBe('TR261116-001');
    expect(generateRequestCode('2026-11-16', 42)).toBe('TR261116-042');
    expect(generateRequestCode('2026-11-16', 1000)).toBe('TR261116-1000');
  });

  it('AC-SUP-13.3: số thứ tự kế tiếp từ mã lớn nhất của ngày (null → 1)', () => {
    expect(nextSequence(null)).toBe(1);
    expect(nextSequence('TR261116-001')).toBe(2);
    expect(nextSequence('TR261116-099')).toBe(100);
    expect(nextSequence('TR261116-xyz')).toBe(1);
  });

  it('AC-SUP-13.3, .11: ngày cần mặc định = hôm nay + TransferLeadDays (2 → 18/11; 0 → hôm nay; 30 → 16/12; qua tháng, qua năm)', () => {
    expect(defaultNeedByDate('2026-11-16', 2)).toBe('2026-11-18');
    expect(defaultNeedByDate('2026-11-16', 0)).toBe('2026-11-16');
    expect(defaultNeedByDate('2026-11-16', 30)).toBe('2026-12-16');
    expect(defaultNeedByDate('2026-11-29', 2)).toBe('2026-12-01');
    expect(defaultNeedByDate('2026-12-31', 2)).toBe('2027-01-02');
  });
});

describe('parseCreateBody (BR-63, BR-64)', () => {
  const ok = { fromFactoryId: 2, toFactoryId: 1, materialId: 7, requestedQtyKg: 1000 };
  const DEFAULT_NEED = '2026-11-18';
  const errorsOf = (body: Record<string, unknown>) => {
    const r = parseCreateBody(body, TODAY, DEFAULT_NEED);
    return 'errors' in r ? r.errors.map((e) => e.field) : [];
  };

  it('AC-SUP-13.3: ngày cần bỏ trống → mặc định; có thì giữ (kể cả đúng hôm nay)', () => {
    expect(parseCreateBody(ok, TODAY, DEFAULT_NEED)).toEqual({ ...ok, needByDate: DEFAULT_NEED });
    expect(parseCreateBody({ ...ok, needByDate: '2026-11-25' }, TODAY, DEFAULT_NEED)).toMatchObject({ needByDate: '2026-11-25' });
    expect(parseCreateBody({ ...ok, needByDate: TODAY }, TODAY, DEFAULT_NEED)).toMatchObject({ needByDate: TODAY });
    expect(parseCreateBody({ ...ok, needByDate: null }, TODAY, DEFAULT_NEED)).toMatchObject({ needByDate: DEFAULT_NEED });
  });

  it('AC-SUP-13.4: ngày cần trước hôm nay, sai dạng → lỗi needByDate', () => {
    expect(errorsOf({ ...ok, needByDate: '2026-11-15' })).toEqual(['needByDate']);
    expect(errorsOf({ ...ok, needByDate: '16/11/2026' })).toEqual(['needByDate']);
    expect(errorsOf({ ...ok, needByDate: 20261117 })).toEqual(['needByDate']);
  });

  it('AC-SUP-13.4: nhà máy cho trùng nhà máy nhận → lỗi toFactoryId', () => {
    expect(errorsOf({ ...ok, toFactoryId: 2 })).toEqual(['toFactoryId']);
  });

  it('AC-SUP-13.4: kg phải nguyên dương, ≤ trần', () => {
    for (const kg of [0, -5, 10.5, '1000', null, 1_000_000_000]) expect(errorsOf({ ...ok, requestedQtyKg: kg }), String(kg)).toEqual(['requestedQtyKg']);
    expect(errorsOf({ ...ok, requestedQtyKg: 999_999_999 })).toEqual([]);
    expect(errorsOf({ ...ok, requestedQtyKg: 1 })).toEqual([]);
  });

  it('thiếu hoặc sai id, trường lạ → lỗi theo trường', () => {
    expect(errorsOf({})).toEqual(['fromFactoryId', 'toFactoryId', 'materialId', 'requestedQtyKg']);
    expect(errorsOf({ ...ok, materialId: 0 })).toEqual(['materialId']);
    expect(errorsOf({ ...ok, extra: 1 })).toEqual(['extra']);
  });
});

describe('checkAgainstSurplus (BR-60, BR-63)', () => {
  it('AC-SUP-13.4: kg vượt dư → lỗi nêu số kg tối đa; bằng dư hoặc ít hơn → hợp lệ; dư 0 → tối đa 0 kg', () => {
    expect(checkAgainstSurplus(3501, 3500)?.message).toContain('tối đa 3500 kg');
    expect(checkAgainstSurplus(3500, 3500)).toBeNull();
    expect(checkAgainstSurplus(1, 3500)).toBeNull();
    expect(checkAgainstSurplus(1, 0)?.message).toContain('tối đa 0 kg');
    expect(checkAgainstSurplus(3501, 3500)?.field).toBe('requestedQtyKg');
  });
});

describe('chuyển trạng thái (BR-63)', () => {
  const errorsOf = (body: Record<string, unknown>) => {
    const r = parseStatusBody(body);
    return 'errors' in r ? r.errors.map((e) => e.field) : [];
  };

  it('AC-SUP-13.8: MATCHED bắt buộc số TO (thiếu, rỗng toàn dấu cách → lỗi); có số TO → cắt khoảng trắng', () => {
    expect(errorsOf({ status: 'MATCHED' })).toEqual(['transferNumber']);
    expect(errorsOf({ status: 'MATCHED', transferNumber: '   ' })).toEqual(['transferNumber']);
    expect(parseStatusBody({ status: 'MATCHED', transferNumber: ' TO-001 ' })).toEqual({ status: 'MATCHED', transferNumber: 'TO-001' });
    expect(errorsOf({ status: 'MATCHED', transferNumber: 'X'.repeat(31) })).toEqual(['transferNumber']);
  });

  it('EXPIRED, CANCELLED không nhận số TO; trạng thái đích khác (SENT, chữ lạ, thiếu) → lỗi status', () => {
    expect(parseStatusBody({ status: 'CANCELLED' })).toEqual({ status: 'CANCELLED', transferNumber: null });
    expect(parseStatusBody({ status: 'EXPIRED', transferNumber: null })).toEqual({ status: 'EXPIRED', transferNumber: null });
    expect(errorsOf({ status: 'CANCELLED', transferNumber: 'TO-001' })).toEqual(['transferNumber']);
    expect(errorsOf({ status: 'SENT' })).toEqual(['status']);
    expect(errorsOf({ status: 'XYZ' })).toEqual(['status']);
    expect(errorsOf({})).toEqual(['status']);
    expect(errorsOf({ status: 'CANCELLED', khac: 1 })).toEqual(['khac']);
  });

  it('AC-SUP-13.8: chỉ SENT đổi được; MATCHED, EXPIRED, CANCELLED là trạng thái cuối', () => {
    expect(canChangeStatus('SENT')).toBe(true);
    for (const s of ['MATCHED', 'EXPIRED', 'CANCELLED'] as const) expect(canChangeStatus(s)).toBe(false);
  });
});

describe('selectMatchCandidates (BR-65)', () => {
  const request = { requestDate: '2026-11-10', fromFactoryId: 2, toFactoryId: 1, materialId: 7 };
  const line = (over: Partial<MatchLineFacts> & { id?: number } = {}): MatchLineFacts & { id: number } => ({
    id: 1,
    transferNumber: 'TO-001',
    materialId: 7,
    fromFactoryId: 2,
    toFactoryId: 1,
    batchSnapshotDate: '2026-11-12',
    ...over,
  });

  it('AC-SUP-13.7: giữ dòng cùng NL, cùng kho đi, cùng kho đến, lần nạp có ngày chốt ≥ ngày tạo (kể cả đúng ngày tạo)', () => {
    expect(selectMatchCandidates(request, [line(), line({ id: 2, transferNumber: 'TO-002', batchSnapshotDate: '2026-11-10' })]).map((l) => l.transferNumber)).toEqual(['TO-001', 'TO-002']);
  });

  it('AC-SUP-13.7: loại dòng khác NL, khác kho đi, khác kho đến, lần nạp trước ngày tạo', () => {
    const rows = [
      line({ id: 1, transferNumber: 'TO-A', materialId: 8 }),
      line({ id: 2, transferNumber: 'TO-B', fromFactoryId: 3 }),
      line({ id: 3, transferNumber: 'TO-C', toFactoryId: 4 }),
      line({ id: 4, transferNumber: 'TO-D', batchSnapshotDate: '2026-11-09' }),
      line({ id: 5, transferNumber: 'TO-OK' }),
    ];
    expect(selectMatchCandidates(request, rows).map((l) => l.transferNumber)).toEqual(['TO-OK']);
  });

  it('một dòng mỗi số TO (lần nạp mới nhất), xếp ngày chốt mới trước rồi số TO', () => {
    const rows = [
      line({ id: 1, transferNumber: 'TO-002', batchSnapshotDate: '2026-11-11' }),
      line({ id: 2, transferNumber: 'TO-001', batchSnapshotDate: '2026-11-12' }),
      line({ id: 3, transferNumber: 'TO-002', batchSnapshotDate: '2026-11-13' }),
      line({ id: 4, transferNumber: 'TO-003', batchSnapshotDate: '2026-11-13' }),
    ];
    const out = selectMatchCandidates(request, rows);
    expect(out.map((l) => [l.transferNumber, l.batchSnapshotDate])).toEqual([
      ['TO-002', '2026-11-13'],
      ['TO-003', '2026-11-13'],
      ['TO-001', '2026-11-12'],
    ]);
    expect(out[0].id).toBe(3);
  });

  it('không có ứng viên → mảng rỗng', () => {
    expect(selectMatchCandidates(request, [])).toEqual([]);
  });
});
