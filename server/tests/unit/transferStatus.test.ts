// Đáp án tính tay cho trạng thái TO (plan TASK-TO, BR-43, BR-44). Ngày chốt C = 2026-10-05 trong mọi ca trừ khi ghi khác.
// Test thuần: không CSDL, không đồng hồ hệ thống.
import { describe, expect, it } from 'vitest';
import {
  daysBetween,
  isLongTransit,
  lineDisplayStatus,
  transferDisplayStatus,
  transitAgeDays,
  type TransferLineFacts,
} from '../../src/modules/transfer/domain/transferStatus.js';

const C = '2026-10-05';
const line = (transferStatus: TransferLineFacts['transferStatus'], shippedDate: string | null, receivedDate: string | null = null): TransferLineFacts => ({
  transferStatus,
  shippedDate,
  receivedDate,
});

describe('BR-43: trạng thái hiển thị tại ngày chốt C', () => {
  it.each([
    ['Created, chưa có ngày xuất', line('Created', null), 'NOT_SHIPPED'],
    ['Created dù có ngày xuất (chỉ là kế hoạch, BR-20)', line('Created', '2026-10-01'), 'NOT_SHIPPED'],
    ['Shipped, chưa nhận', line('Shipped', '2026-10-01'), 'IN_TRANSIT'],
    ['Shipped, ngày xuất sau C (chưa xuất tại C)', line('Shipped', '2026-10-06'), 'NOT_SHIPPED'],
    ['Shipped, nhận đúng ngày C → đã nhận tại C', line('Shipped', '2026-10-03', '2026-10-05'), 'RECEIVED'],
    ['Shipped, nhận sau C → còn đi đường tại C (BR-20)', line('Shipped', '2026-10-03', '2026-10-06'), 'IN_TRANSIT'],
    ['Received, nhận trước C', line('Received', '2026-10-02', '2026-10-04'), 'RECEIVED'],
    ['Received, nhận sau C → đi đường tại C', line('Received', '2026-10-02', '2026-10-07'), 'IN_TRANSIT'],
  ])('%s', (_name, facts, expected) => {
    expect(lineDisplayStatus(facts, C)).toBe(expected);
  });
});

describe('BR-44: tuổi đi đường và cờ đi lâu (N = 7)', () => {
  it('tuổi = C − ngày xuất; 2026-09-28 → 7 ngày, 2026-10-01 → 4 ngày', () => {
    expect(transitAgeDays(line('Shipped', '2026-09-28'), C)).toBe(7);
    expect(transitAgeDays(line('Shipped', '2026-10-01'), C)).toBe(4);
  });

  it('không đi đường → tuổi null', () => {
    expect(transitAgeDays(line('Created', null), C)).toBeNull();
    expect(transitAgeDays(line('Shipped', '2026-10-03', '2026-10-05'), C)).toBeNull();
  });

  it.each([
    [6, false],
    [7, true],
    [8, true],
    [null, false],
  ])('tuổi %s, N = 7 → đi lâu: %s', (age, expected) => {
    expect(isLongTransit(age, 7)).toBe(expected);
  });

  it('đổi lịch: N = 3 thì tuổi 4 đã là đi lâu', () => {
    expect(isLongTransit(4, 3)).toBe(true);
  });
});

describe('daysBetween theo lịch (không phụ thuộc múi giờ máy)', () => {
  it.each([
    ['2026-09-28', '2026-10-05', 7],
    ['2026-02-27', '2026-03-01', 2],
    ['2028-02-28', '2028-03-01', 2],
    ['2026-10-05', '2026-10-05', 0],
  ])('%s → %s = %i', (from, to, days) => {
    expect(daysBetween(from, to)).toBe(days);
  });
});

describe('trạng thái tổng hợp của TO (đầu trang chi tiết)', () => {
  it('không có dòng → null', () => {
    expect(transferDisplayStatus([])).toBeNull();
  });

  it('có dòng đang đi đường → Đang đi đường', () => {
    expect(transferDisplayStatus(['IN_TRANSIT', 'RECEIVED'])).toBe('IN_TRANSIT');
  });

  it('tất cả đã nhận → Đã nhận; tất cả chưa xuất → Chưa xuất', () => {
    expect(transferDisplayStatus(['RECEIVED', 'RECEIVED'])).toBe('RECEIVED');
    expect(transferDisplayStatus(['NOT_SHIPPED', 'NOT_SHIPPED'])).toBe('NOT_SHIPPED');
  });

  it('trộn đã nhận và chưa xuất, không dòng nào đi đường → Một phần', () => {
    expect(transferDisplayStatus(['RECEIVED', 'NOT_SHIPPED'])).toBe('PARTIAL');
  });
});
