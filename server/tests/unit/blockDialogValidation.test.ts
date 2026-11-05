// Hộp thoại Khóa hàng / Mở khóa: ô bắt buộc bỏ trống báo lỗi bằng chữ của ứng dụng theo ngôn ngữ đang chọn (không phải thông báo native của trình duyệt),
// và số kg trong thông báo vượt SOH của server được định dạng như bảng (AC-LOC-02.3, AC-ALL-04.4, AC-ALL-04.5).
import { describe, expect, it } from 'vitest';
import { formatBlockServerMessage, keepFieldError, validateCreateBlock, validateReleaseBlock } from '../../../client/src/blocks/blockValidation';
import { MESSAGES } from '../../../client/src/i18n/dictionary';
import { createFormatters } from '../../../client/src/i18n/format';

const full = { factoryId: '1', materialId: '2', kg: '100', startDate: '2026-11-05' };

describe('validateCreateBlock', () => {
  for (const lang of ['vi', 'en'] as const) {
    const b = MESSAGES[lang].blocks;
    it(`AC-LOC-02.3: ô bắt buộc bỏ trống báo đúng ô, đúng chữ (${lang}), thứ tự nhà máy → nguyên liệu → kg → ngày`, () => {
      expect(validateCreateBlock({ ...full, factoryId: '', materialId: '' }, b)).toEqual({ field: 'factoryId', text: b.create.needFactory });
      expect(validateCreateBlock({ ...full, materialId: '' }, b)).toEqual({ field: 'materialId', text: b.create.needMaterial });
      expect(validateCreateBlock({ ...full, kg: '' }, b)).toEqual({ field: 'kg', text: b.create.needKg });
      expect(validateCreateBlock({ ...full, kg: '0' }, b)).toEqual({ field: 'kg', text: b.create.badKg });
      expect(validateCreateBlock({ ...full, kg: '1.5' }, b)).toEqual({ field: 'kg', text: b.create.badKg });
      expect(validateCreateBlock({ ...full, startDate: '' }, b)).toEqual({ field: 'startDate', text: b.create.needStartDate });
      expect(validateCreateBlock(full, b)).toBeNull();
    });
  }

  it('AC-LOC-02.3: chữ lỗi khác nhau giữa VI và EN, không phải chữ native của trình duyệt', () => {
    const vi = validateCreateBlock({ ...full, factoryId: '' }, MESSAGES.vi.blocks)!.text;
    const en = validateCreateBlock({ ...full, factoryId: '' }, MESSAGES.en.blocks)!.text;
    expect(vi).toBe('Chọn nhà máy');
    expect(en).toBe('Select a factory');
    expect(`${vi}${en}`).not.toMatch(/Please select/);
  });
});

describe('validateReleaseBlock', () => {
  for (const lang of ['vi', 'en'] as const) {
    const b = MESSAGES[lang].blocks;
    it(`AC-LOC-02.2: ngày kết thúc trống hoặc trước ngày bắt đầu báo lỗi dưới ô (${lang})`, () => {
      expect(validateReleaseBlock({ endDate: '' }, '2026-11-05', b)).toEqual({ field: 'endDate', text: b.release.needEndDate });
      expect(validateReleaseBlock({ endDate: '2026-11-04' }, '2026-11-05', b)).toEqual({ field: 'endDate', text: b.release.endBeforeStart });
      expect(validateReleaseBlock({ endDate: '2026-11-05' }, '2026-11-05', b)).toBeNull();
    });
  }
});

describe('formatBlockServerMessage', () => {
  const fmt = createFormatters();

  it('AC-LOC-02.3: số kg tối đa còn khóa được có dấu phân cách nghìn như bảng (4828 → 4,828)', () => {
    expect(formatBlockServerMessage('Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: 4828 kg', fmt)).toBe('Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: 4,828 kg');
    expect(formatBlockServerMessage('Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: 0 kg', fmt)).toBe('Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: 0 kg');
    expect(formatBlockServerMessage('Tổng khóa vượt tồn (SOH). Tối đa còn khóa được: 1234567 kg', fmt)).toContain('1,234,567 kg');
  });

  it('AC-ALL-04.4: thông báo khác của server giữ nguyên chữ', () => {
    for (const text of ['Lệnh khóa đã được mở', 'Chưa có số tồn (SOH) cho cặp này, chưa khóa được', 'Phiên 4828 kg hết hạn']) {
      expect(formatBlockServerMessage(text, fmt)).toBe(text);
    }
  });
});

describe('keepFieldError', () => {
  const b = MESSAGES.vi.blocks;
  it('AC-LOC-02.3: ô đã sửa đúng thì lỗi của ô đó tự xóa, ô còn sai giữ nguyên đối tượng lỗi', () => {
    const shown = validateCreateBlock({ ...full, factoryId: '' }, b);
    expect(keepFieldError(shown, validateCreateBlock({ ...full, factoryId: '1' }, b))).toBeNull();
    expect(keepFieldError(shown, validateCreateBlock({ ...full, factoryId: '' }, b))).toBe(shown);
    expect(keepFieldError(shown, validateCreateBlock({ ...full, factoryId: '1', kg: '' }, b))).toBeNull();
    expect(keepFieldError(null, validateCreateBlock({ ...full, kg: '' }, b))).toBeNull();
  });
});
