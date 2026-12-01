// Số ít/số nhiều tiếng Anh ở các câu đếm của nhóm vị thế (US-ALL-04, AC-ALL-04.2): đáp án tính tay cho 0, 1, 2, 1234. Tiếng Việt không đổi.
import { describe, expect, it } from 'vitest';
import { MESSAGES } from '../../../client/src/i18n/dictionary';

const en = MESSAGES.en;
const vi = MESSAGES.vi;

describe('số ít/số nhiều tiếng Anh', () => {
  it.each([
    ['0', '0 rows'],
    ['1', '1 row'],
    ['2', '2 rows'],
    ['1,234', '1,234 rows'],
  ])('AC-ALL-04.2: nhãn phân trang %s → %s', (n, expected) => {
    expect(en.common.table.rows(n)).toBe(expected);
  });

  it.each([
    ['0', 'Created 0 requests (SENT): X'],
    ['1', 'Created 1 request (SENT): X'],
    ['2', 'Created 2 requests (SENT): X'],
    ['1,234', 'Created 1,234 requests (SENT): X'],
  ])('AC-ALL-04.2: đề nghị vừa tạo %s → %s', (n, expected) => {
    expect(en.purchaseRequests.page.created(n, 'X')).toBe(expected);
  });

  it('AC-ALL-04.2: ô, chuyến, cặp, ngày, dòng', () => {
    expect(en.deliveryPlans.saved('1')).toBe('Delivery plan saved (1 cell changed)');
    expect(en.deliveryPlans.saved('2')).toBe('Delivery plan saved (2 cells changed)');
    expect(en.deliveryPlans.suggestion.filled('1')).toContain('Filled 1 draft cell ');
    expect(en.deliveryPlans.suggestion.beforeWeek('A', '1')).toBe('A: 1 suggested delivery before this week are not planned yet');
    expect(en.position.detail.po.title(1)).toBe('Undelivered POs (1 row, oldest first)');
    expect(en.position.detail.po.title(0)).toBe('Undelivered POs (0 rows, oldest first)');
    expect(en.position.detail.usage.activeDays(1)).toBe('1 production day');
    expect(en.position.detail.usage.activeDays(5)).toBe('5 production days');
    expect(en.dashboard.levelAria('Critical', 1)).toBe('Critical: 1 pair');
    expect(en.dashboard.levelAria('Critical', 30)).toBe('Critical: 30 pairs');
    expect(en.dashboard.band.title('1', 1)).toBe('1 pair tracked'); // UI-2: đơn vị "cặp" của ô mức cũ chuyển vào tiêu đề dải mức
    expect(en.dashboard.band.title('0', 0)).toBe('0 pairs tracked');
    expect(en.dashboard.blocked.pairs(1)).toBe('pair');
    expect(en.dashboard.blocked.pairs(9)).toBe('pairs');
    expect(en.purchaseRequests.suggestions.col.baseCell('10', 1)).toBe('10 (1 day)');
  });

  it('tiếng Việt không đổi theo số', () => {
    expect(vi.common.table.rows('1')).toBe('1 dòng');
    expect(vi.dashboard.band.title('1', 1)).toBe('1 cặp đang theo dõi');
    expect(vi.dashboard.blocked.pairs(1)).toBe('cặp');
    expect(vi.purchaseRequests.page.created('1', 'X')).toBe('Đã tạo 1 đề nghị (SENT): X');
  });
});
