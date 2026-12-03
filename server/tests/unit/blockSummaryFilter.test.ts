// Thẻ tóm tắt và chip lọc trạng thái của Tồn bị khóa (AC-LOC-02.9 → .13): quy tắc bấm thẻ, chữ hai ngôn ngữ, và chốt G3 (giao diện không cộng).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  blockEmptyKind,
  DEFAULT_STATUS_FILTER,
  STATUS_FILTERS,
  statusAfterCardClick,
  statusFilterForCount,
} from '../../../client/src/blocks/blockStatusFilter';
import { countActiveFilters } from '../../../client/src/ui/filterCount';
import { MESSAGES } from '../../../client/src/i18n/dictionary';

const read = (file: string) => readFileSync(path.resolve(__dirname, '../../../client/src/blocks', file), 'utf8');

describe('AC-LOC-02.11: chip lọc trạng thái', () => {
  it('đúng 3 chip Tất cả · Đang khóa · Đã mở khóa, giá trị là chuỗi API nhận (BR-28)', () => {
    expect([...STATUS_FILTERS]).toEqual(['', 'ACTIVE', 'RELEASED']);
    const vi = MESSAGES.vi.blocks;
    expect([vi.all, vi.summary.active, vi.summary.released]).toEqual(['Tất cả', 'Đang khóa', 'Đã mở khóa']);
  });
});

describe('AC-LOC-02.12: bấm thẻ đặt chip tương ứng', () => {
  it('bấm thẻ Đang khóa → ACTIVE; bấm thẻ Đã mở khóa → RELEASED; bấm lại thẻ đang chọn → về Tất cả', () => {
    expect(statusAfterCardClick('', 'ACTIVE')).toBe('ACTIVE');
    expect(statusAfterCardClick('', 'RELEASED')).toBe('RELEASED');
    expect(statusAfterCardClick('RELEASED', 'ACTIVE')).toBe('ACTIVE');
    expect(statusAfterCardClick('ACTIVE', 'ACTIVE')).toBe('');
  });
});

describe('AC-LOC-02.13: mở trang mặc định Đang khóa (chủ dự án yêu cầu 03/12/2026)', () => {
  it('AC-LOC-02.13: mặc định là ACTIVE, một trong ba chip', () => {
    expect(DEFAULT_STATUS_FILTER).toBe('ACTIVE');
    expect(STATUS_FILTERS).toContain(DEFAULT_STATUS_FILTER);
  });

  it('AC-LOC-02.13: BlocksPage khởi tạo trạng thái từ hằng mặc định và gửi đúng giá trị đó lên API', () => {
    const page = read('BlocksPage.tsx');
    expect(page).toContain('useState<string>(DEFAULT_STATUS_FILTER)');
    expect(page).toContain('toQueryString(query, { factoryId, status })');
  });

  it('AC-LOC-02.13: "Bộ lọc (n)" không tính mặc định; Đã mở khóa tính 1', () => {
    const count = (status: string) => countActiveFilters({ factoryId: '', status: statusFilterForCount(status) });
    expect([count('ACTIVE'), count(''), count('RELEASED')]).toEqual([0, 0, 1]);
  });

  it('AC-LOC-02.13: câu bảng trống', () => {
    expect(blockEmptyKind('', '', 'ACTIVE')).toBe('emptyActive');
    expect(blockEmptyKind('', '', '')).toBe('emptyNoData');
    expect(blockEmptyKind('', '', 'RELEASED')).toBe('emptyFiltered');
    expect(blockEmptyKind('abc', '', 'ACTIVE')).toBe('emptyFiltered');
    expect(blockEmptyKind('', '1', 'ACTIVE')).toBe('emptyFiltered');
    expect([MESSAGES.vi.blocks.emptyActive, MESSAGES.en.blocks.emptyActive]).toEqual(['Không có lệnh nào đang khóa', 'No active blocks']);
  });
});

describe('AC-LOC-02.9: chữ của ba thẻ', () => {
  it('VI: "n lệnh", "x kg"; EN: số ít, số nhiều', () => {
    const vi = MESSAGES.vi.blocks.summary;
    expect([vi.activeValue('3'), vi.activeKgValue('10.300'), vi.releasedValue('1')]).toEqual(['3 lệnh', '10.300 kg', '1 lệnh']);
    const en = MESSAGES.en.blocks.summary;
    expect([en.activeValue('1'), en.activeValue('3'), en.releasedValue('2')]).toEqual(['1 order', '3 orders', '2 orders']);
  });

  it('G3: giao diện chỉ hiển thị số của server, không cộng hay đếm lại từ các dòng của bảng', () => {
    const code = read('BlockSummary.tsx') + read('BlocksPage.tsx');
    expect(code).not.toMatch(/\.reduce\(|\.filter\(\(?\w+\)? => \w+\.status/);
    expect(code).toContain('summary.activeKg');
  });
});
