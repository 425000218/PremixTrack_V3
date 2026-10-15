// Quy tắc đề nghị mua (TASK-029): mã, kiểm dòng tạo (AC-T29.03), đổi trạng thái (AC-08.05, AC-T29.04), điền sẵn ngày cần (AC-T29.05).
import { describe, expect, it } from 'vitest';
import {
  canChangeStatus,
  generateRequestCode,
  nextSequence,
  parseCreateBody,
  parseStatusBody,
  prefillNeedBy,
} from '../../src/modules/purchase-request/domain/requestRules.js';

const TODAY = '2026-10-10';
const line = (over: Record<string, unknown> = {}) => ({ factoryId: 1, materialId: 2, requestedQtyKg: 1000, supplierId: 3, needByDate: '2026-10-20', ...over });
const fields = (r: ReturnType<typeof parseCreateBody>) => ('errors' in r ? r.errors.map((e) => e.field) : []);

describe('mã đề nghị', () => {
  it('PR + yyMMdd + - + số thứ tự 3 chữ số', () => {
    expect(generateRequestCode(TODAY, 1)).toBe('PR261010-001');
    expect(generateRequestCode('2027-01-05', 42)).toBe('PR270105-042');
    expect(generateRequestCode(TODAY, 1000)).toBe('PR261010-1000');
  });

  it('số kế tiếp từ mã lớn nhất trong ngày', () => {
    expect(nextSequence(null)).toBe(1);
    expect(nextSequence('PR261010-007')).toBe(8);
    expect(nextSequence('PR261010-999')).toBe(1000);
  });
});

describe('parseCreateBody (AC-T29.03)', () => {
  it('dòng hợp lệ → chuẩn hóa; NCC, ngày cần bỏ trống → null', () => {
    expect(parseCreateBody({ lines: [line(), line({ materialId: 5, supplierId: null, needByDate: '' })] }, TODAY)).toEqual({
      lines: [
        { factoryId: 1, materialId: 2, requestedQtyKg: 1000, supplierId: 3, needByDate: '2026-10-20' },
        { factoryId: 1, materialId: 5, requestedQtyKg: 1000, supplierId: null, needByDate: null },
      ],
    });
  });

  it('kg ≤ 0, kg lẻ, ngày cần trước hôm nay, cặp lặp, trường lạ → lỗi theo trường', () => {
    const r = parseCreateBody(
      {
        lines: [
          line({ requestedQtyKg: 0 }),
          line({ materialId: 6, requestedQtyKg: 10.5 }),
          line({ materialId: 7, needByDate: '2026-10-09' }),
          line({ materialId: 7 }),
          line({ materialId: 8, price: 1 }),
        ],
      },
      TODAY,
    );
    expect(fields(r)).toEqual(['lines[0].requestedQtyKg', 'lines[1].requestedQtyKg', 'lines[2].needByDate', 'lines[3].materialId', 'lines[4].price']);
  });

  it('ngày cần = hôm nay được; lines rỗng hoặc thiếu → lỗi', () => {
    expect('lines' in parseCreateBody({ lines: [line({ needByDate: TODAY })] }, TODAY)).toBe(true);
    expect(fields(parseCreateBody({ lines: [] }, TODAY))).toEqual(['lines']);
    expect(fields(parseCreateBody({}, TODAY))).toEqual(['lines']);
  });
});

describe('parseStatusBody, canChangeStatus (BR-27a)', () => {
  it('AC-08.05: MATCHED thiếu số PO hoặc toàn khoảng trắng → lỗi', () => {
    expect('errors' in parseStatusBody({ status: 'MATCHED' })).toBe(true);
    expect('errors' in parseStatusBody({ status: 'MATCHED', poNumber: '   ' })).toBe(true);
    expect(parseStatusBody({ status: 'MATCHED', poNumber: '  PO-123 ' })).toEqual({ status: 'MATCHED', poNumber: 'PO-123' });
    expect('errors' in parseStatusBody({ status: 'MATCHED', poNumber: 'x'.repeat(31) })).toBe(true);
  });

  it('EXPIRED, CANCELLED không cần số PO; gửi số PO → lỗi; SENT hoặc trạng thái lạ → lỗi', () => {
    expect(parseStatusBody({ status: 'EXPIRED' })).toEqual({ status: 'EXPIRED', poNumber: null });
    expect(parseStatusBody({ status: 'CANCELLED', poNumber: '' })).toEqual({ status: 'CANCELLED', poNumber: null });
    expect('errors' in parseStatusBody({ status: 'CANCELLED', poNumber: 'PO-1' })).toBe(true);
    expect('errors' in parseStatusBody({ status: 'SENT' })).toBe(true);
    expect('errors' in parseStatusBody({ status: 'DONE' })).toBe(true);
  });

  it('chỉ SENT đổi được', () => {
    expect(canChangeStatus('SENT')).toBe(true);
    for (const s of ['MATCHED', 'EXPIRED', 'CANCELLED'] as const) expect(canChangeStatus(s)).toBe(false);
  });
});

describe('prefillNeedBy (AC-T29.05)', () => {
  it('ngày hết hàng sau hôm nay → giữ; trước, bằng hoặc không có → hôm nay', () => {
    expect(prefillNeedBy('2026-10-15', TODAY)).toBe('2026-10-15');
    expect(prefillNeedBy('2026-10-05', TODAY)).toBe(TODAY);
    expect(prefillNeedBy(TODAY, TODAY)).toBe(TODAY);
    expect(prefillNeedBy(null, TODAY)).toBe(TODAY);
  });
});
