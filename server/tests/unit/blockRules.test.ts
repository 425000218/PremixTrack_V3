// Quy tắc tồn bị khóa (TASK-027, FEATURE-06): kiểm dữ liệu khóa (AC-T27.01), mở khóa (AC-06.04, AC-T27.02), trạng thái (BR-28).
import { describe, expect, it } from 'vitest';
import { blockStatus, checkRelease, exceedsStock, parseNewBlock, parseReleaseBody } from '../../src/modules/blocks/domain/blockRules.js';

const valid = { factoryId: 1, materialId: 2, blockedKg: 100, reason: '  Chờ kết quả test  ', startDate: '2026-10-05' };
const fields = (r: ReturnType<typeof parseNewBlock> | ReturnType<typeof parseReleaseBody>) => ('errors' in r ? r.errors.map((e) => e.field) : []);

describe('parseNewBlock', () => {
  it('hợp lệ → chuẩn hóa lý do (cắt khoảng trắng), giữ ngày', () => {
    expect(parseNewBlock(valid)).toEqual({ block: { ...valid, reason: 'Chờ kết quả test' } });
  });

  it('lý do trống hoặc thiếu → null', () => {
    expect(parseNewBlock({ ...valid, reason: '   ' })).toMatchObject({ block: { reason: null } });
    const { reason: _r, ...noReason } = valid;
    expect(parseNewBlock(noReason)).toMatchObject({ block: { reason: null } });
  });

  it('số kg ≤ 0, lẻ, chuỗi → lỗi blockedKg (BR-28)', () => {
    for (const kg of [0, -5, 1.5, '100', null]) expect(fields(parseNewBlock({ ...valid, blockedKg: kg })), String(kg)).toEqual(['blockedKg']);
  });

  it('lý do > 250 ký tự → lỗi; đúng 250 → được', () => {
    expect(fields(parseNewBlock({ ...valid, reason: 'x'.repeat(251) }))).toEqual(['reason']);
    expect('block' in parseNewBlock({ ...valid, reason: 'x'.repeat(250) })).toBe(true);
  });

  it('thiếu cặp, ngày sai, trường lạ → liệt kê đủ lỗi theo trường', () => {
    expect(fields(parseNewBlock({ blockedKg: 1, startDate: '2026-02-30', status: 'X' })).sort()).toEqual(
      ['factoryId', 'materialId', 'startDate', 'status'].sort(),
    );
  });
});

describe('parseReleaseBody', () => {
  it('thiếu hoặc sai ngày kết thúc → lỗi endDate (AC-06.04)', () => {
    expect(fields(parseReleaseBody({}))).toEqual(['endDate']);
    expect(fields(parseReleaseBody({ endDate: '05/10/2026' }))).toEqual(['endDate']);
  });

  it('hợp lệ → ngày kết thúc', () => {
    expect(parseReleaseBody({ endDate: '2026-10-06' })).toEqual({ endDate: '2026-10-06' });
  });
});

describe('checkRelease', () => {
  const open = { startDate: '2026-10-05', endDate: null };

  it('lệnh đang khóa, ngày kết thúc ≥ ngày bắt đầu → mở được (cùng ngày bắt đầu cũng được)', () => {
    expect(checkRelease(open, '2026-10-06')).toBeNull();
    expect(checkRelease(open, '2026-10-05')).toBeNull();
  });

  it('ngày kết thúc trước ngày bắt đầu → END_BEFORE_START', () => {
    expect(checkRelease(open, '2026-10-04')).toBe('END_BEFORE_START');
  });

  it('lệnh đã mở khóa → ALREADY_RELEASED (409)', () => {
    expect(checkRelease({ startDate: '2026-10-05', endDate: '2026-10-07' }, '2026-10-08')).toBe('ALREADY_RELEASED');
  });

  it('đã mở khóa và ngày mới trước ngày bắt đầu → báo đã mở trước (409 trước 400)', () => {
    expect(checkRelease({ startDate: '2026-10-05', endDate: '2026-10-07' }, '2026-10-01')).toBe('ALREADY_RELEASED');
  });
});

describe('blockStatus (BR-28: suy ra từ EndDate)', () => {
  it('không có EndDate → ACTIVE; có → RELEASED', () => {
    expect(blockStatus(null)).toBe('ACTIVE');
    expect(blockStatus('2026-10-06')).toBe('RELEASED');
  });
});

describe('exceedsStock (BR-28a, AC-06.05)', () => {
  const stock = { snapshotDate: '2026-10-05', sohKg: 184_846, activeBlockedKg: 99_000 };
  it('tổng đang khóa + lệnh mới ≤ SOH → khóa được; bằng đúng phần còn lại cũng được', () => {
    expect(exceedsStock(stock, 1)).toBeNull();
    expect(exceedsStock(stock, 85_846)).toBeNull();
  });
  it('vượt → trả số kg tối đa còn khóa được (lỗi đã gặp: 66 + 33 + 100 tấn trên SOH 184,8 tấn)', () => {
    expect(exceedsStock(stock, 100_000)).toEqual({ maxKg: 85_846 });
    expect(exceedsStock(stock, 85_847)).toEqual({ maxKg: 85_846 });
  });
  it('đã khóa vượt từ trước, hoặc SOH 0 / chưa có số tồn → tối đa 0, không khóa thêm được', () => {
    expect(exceedsStock({ ...stock, activeBlockedKg: 199_000 }, 1)).toEqual({ maxKg: 0 });
    expect(exceedsStock({ snapshotDate: null, sohKg: 0, activeBlockedKg: 0 }, 1)).toEqual({ maxKg: 0 });
  });
});
