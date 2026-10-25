// Test domain/qualityChecks.ts: kiểm chéo bộ 5 file (BR-15d). Dung sai = số hạng cộng trừ × 0,5 kg (BR-01a, Q-023).
// Đáp án tính tay trong từng ca; không ca nào gọi CSDL.
import { describe, expect, it } from 'vitest';
import type { MovementRecord } from '../../src/modules/import/domain/movement.js';
import {
  checkBagMultiple,
  checkClosedEqualsSoh,
  checkMovementBalance,
  checkPorEqualsReceive,
  checkTransitEqualsTransfers,
  QUALITY_RULES,
  receiveWindow,
} from '../../src/modules/import/domain/qualityChecks.js';
import type { TransferRecord } from '../../src/modules/import/domain/transfer.js';

const mv = (factoryId: number, materialId: number, q: Partial<MovementRecord['qty']> = {}): MovementRecord => ({
  factoryId,
  materialId,
  qty: { begin: 0, receive: 0, wipIssue: 0, transferIn: 0, transferOut: 0, adjust: 0, closed: 0, ...q },
});

const to = (from: number, material: number, status: TransferRecord['status'], shipped: number): TransferRecord => ({
  transferNumber: `T${from}${material}${shipped}`,
  materialId: material,
  fromFactoryId: from,
  toFactoryId: 9,
  status,
  shippedDate: '2026-10-01',
  receivedDate: null,
  qty: { transfer: shipped, shipped, received: 0, posted: 0, scrapped: 0 },
});

describe('QUALITY_RULES', () => {
  it('đúng 5 quy tắc BR-15d', () => {
    expect(QUALITY_RULES).toEqual(['MOV_BALANCE', 'CLOSED_EQ_SOH', 'POR_EQ_RECEIVE', 'TRANSIT_EQ_TO', 'BAG_MULTIPLE']);
  });
});

describe('checkMovementBalance (MOV_BALANCE)', () => {
  it('Begin + Receive + Transfer In − Wip Issue − Transfer Out + Adjust = Closed → không cảnh báo', () => {
    // 100 + 50 + 20 − 30 − 10 + (−5) = 125
    expect(checkMovementBalance([mv(1, 1, { begin: 100, receive: 50, transferIn: 20, wipIssue: 30, transferOut: 10, adjust: -5, closed: 125 })])).toEqual([]);
  });

  it('lệch trong dung sai 7 × 0,5 = 3,5 kg → bỏ qua; vượt → cảnh báo kèm số lệch', () => {
    const base = { begin: 100, receive: 50, wipIssue: 30 }; // kỳ vọng 120
    expect(checkMovementBalance([mv(1, 1, { ...base, closed: 123 })])).toEqual([]); // lệch 3
    const issues = checkMovementBalance([mv(1, 2, { ...base, closed: 124 })]); // lệch 4 > 3,5
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ ruleCode: 'MOV_BALANCE', factoryId: 1, materialId: 2 });
    expect(issues[0].detail).toBe('Begin 100 + Receive 50 + Transfer In 0 − Wip Issue 30 − Transfer Out 0 + Adjust 0 = 120 ≠ Closed 124 (lệch 4 kg)');
  });
});

describe('checkClosedEqualsSoh (CLOSED_EQ_SOH)', () => {
  it('Closed = SOH RAW theo cặp; lệch trong dung sai 2 × 0,5 = 1 kg → bỏ qua', () => {
    expect(checkClosedEqualsSoh([mv(1, 1, { closed: 500 })], [{ factoryId: 1, materialId: 1, sohKg: 501 }])).toEqual([]);
  });

  it('lệch 2 kg → cảnh báo; thiếu dòng một bên tính 0 (BR-15c) và nêu "không có dòng"', () => {
    const issues = checkClosedEqualsSoh(
      [mv(1, 1, { closed: 500 }), mv(1, 2, { closed: 30 })],
      [{ factoryId: 1, materialId: 1, sohKg: 498 }, { factoryId: 2, materialId: 3, sohKg: 7 }],
    );
    expect(issues.map((i) => [i.ruleCode, i.factoryId, i.materialId, i.detail])).toEqual([
      ['CLOSED_EQ_SOH', 1, 1, 'Closed (Movement) 500 ≠ SOH RAW (On Hand) 498 (lệch 2 kg)'],
      ['CLOSED_EQ_SOH', 1, 2, 'Closed (Movement) 30 ≠ SOH RAW (On Hand) không có dòng (lệch 30 kg)'],
      ['CLOSED_EQ_SOH', 2, 3, 'Closed (Movement) không có dòng ≠ SOH RAW (On Hand) 7 (lệch -7 kg)'],
    ]);
  });
});

describe('receiveWindow', () => {
  it('có ngày chốt trước cùng tháng → DIFF, khoảng (ngày trước + 1 → C)', () => {
    expect(receiveWindow('2026-10-05', '2026-10-02')).toEqual({ fromDate: '2026-10-03', toDate: '2026-10-05', basis: 'DIFF' });
  });

  it('C là ngày 1 của tháng và ngày chốt trước ở tháng khác → MTD của đúng ngày C', () => {
    expect(receiveWindow('2026-10-01', '2026-09-30')).toEqual({ fromDate: '2026-10-01', toDate: '2026-10-01', basis: 'MTD' });
    expect(receiveWindow('2026-10-01', null)).toEqual({ fromDate: '2026-10-01', toDate: '2026-10-01', basis: 'MTD' });
  });

  it('AC-T12.02: không có ngày chốt trước cùng tháng và C không phải ngày 1 → null (không kiểm)', () => {
    expect(receiveWindow('2026-10-05', null)).toBeNull();
    expect(receiveWindow('2026-10-05', '2026-09-30')).toBeNull();
  });
});

describe('checkPorEqualsReceive (POR_EQ_RECEIVE)', () => {
  const window = receiveWindow('2026-10-05', '2026-10-03')!; // DIFF, 04/10 → 05/10

  it('Receive (MTD C − MTD ngày trước) = tổng POR của khoảng → không cảnh báo', () => {
    const issues = checkPorEqualsReceive({
      window,
      current: [mv(1, 1, { receive: 130 })],
      previous: [mv(1, 1, { receive: 100 })],
      receipts: [{ factoryId: 1, materialId: 1, qtyKg: 20 }, { factoryId: 1, materialId: 1, qtyKg: 10 }],
    });
    expect(issues).toEqual([]); // 130 − 100 = 30 = 20 + 10
  });

  it('lệch vượt dung sai (2 MTD + 2 phiếu) × 0,5 = 2 kg → cảnh báo nêu khoảng ngày và số phiếu', () => {
    const issues = checkPorEqualsReceive({
      window,
      current: [mv(1, 1, { receive: 130 })],
      previous: [mv(1, 1, { receive: 100 })],
      receipts: [{ factoryId: 1, materialId: 1, qtyKg: 20 }, { factoryId: 1, materialId: 1, qtyKg: 7 }], // 27 vs 30, lệch 3
    });
    expect(issues).toEqual([
      {
        ruleCode: 'POR_EQ_RECEIVE',
        factoryId: 1,
        materialId: 1,
        detail: 'Tổng POR 2026-10-04 → 2026-10-05 27 (2 phiếu) ≠ Receive của Movement 30 (lệch -3 kg)',
      },
    ]);
  });

  it('cặp chỉ có POR mà Movement không có dòng → Receive 0 → cảnh báo; cơ sở MTD không trừ ngày trước', () => {
    const w = receiveWindow('2026-10-01', null)!;
    const issues = checkPorEqualsReceive({ window: w, current: [], previous: [], receipts: [{ factoryId: 2, materialId: 5, qtyKg: 50 }] });
    expect(issues).toHaveLength(1);
    expect(issues[0].detail).toBe('Tổng POR 2026-10-01 50 (1 phiếu) ≠ Receive của Movement 0 (lệch 50 kg)');
  });
});

describe('checkTransitEqualsTransfers (TRANSIT_EQ_TO)', () => {
  it('SOH TRANSIT của kho = tổng Shipped Qty các TO đang Shipped xuất từ kho đó → không cảnh báo', () => {
    const issues = checkTransitEqualsTransfers(
      [{ factoryId: 1, materialId: 1, qtyKg: 40 }],
      [to(1, 1, 'Shipped', 30), to(1, 1, 'Shipped', 10), to(1, 1, 'Received', 99), to(1, 1, 'Created', 99)], // chỉ Shipped tính
    );
    expect(issues).toEqual([]);
  });

  it('lệch → cảnh báo; TO Shipped mà kho không có TRANSIT (và ngược lại) cũng cảnh báo', () => {
    const issues = checkTransitEqualsTransfers([{ factoryId: 1, materialId: 1, qtyKg: 40 }, { factoryId: 2, materialId: 2, qtyKg: 8 }], [
      to(1, 1, 'Shipped', 30),
      to(3, 3, 'Shipped', 12),
    ]);
    expect(issues.map((i) => [i.factoryId, i.materialId, i.detail])).toEqual([
      [1, 1, 'SOH TRANSIT 40 ≠ tổng Shipped Qty 30 của 1 dòng TO đang Shipped xuất từ kho (lệch 10 kg)'],
      [2, 2, 'SOH TRANSIT 8 ≠ tổng Shipped Qty 0 của 0 dòng TO đang Shipped xuất từ kho (lệch 8 kg)'],
      [3, 3, 'SOH TRANSIT 0 ≠ tổng Shipped Qty 12 của 1 dòng TO đang Shipped xuất từ kho (lệch -12 kg)'],
    ]);
  });
});

describe('checkBagMultiple (BAG_MULTIPLE)', () => {
  const bag = new Map([[1, 25]]);
  const line = (qtyKg: number, materialId = 1) => ({ factoryId: 1, materialId, qtyKg, label: 'PO X' });

  it('bội số bao → không cảnh báo; hàng xá (không có Bao kg) bỏ qua', () => {
    expect(checkBagMultiple([line(50), line(0), line(7, 2)], bag)).toEqual([]);
  });

  it('dư 10 kg so với bao 25 → cảnh báo; dư 1 kg (> dung sai 0,5 kg) cũng cảnh báo; dư 0,4 bỏ qua', () => {
    expect(checkBagMultiple([line(60)], bag)[0].detail).toBe('PO X: 60 kg không phải bội số bao 25 kg');
    expect(checkBagMultiple([line(51)], bag)).toHaveLength(1);
    expect(checkBagMultiple([line(50.4)], bag)).toEqual([]);
    expect(checkBagMultiple([line(49.6)], bag)).toEqual([]); // thiếu 0,4 so với 50 → trong dung sai
  });
});
