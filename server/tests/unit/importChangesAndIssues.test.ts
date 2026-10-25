// Test domain/importChanges.ts (nạp bù BR-38, ghi chú lần nạp) và domain/rowIssue.ts (vị trí lỗi, số dòng lỗi, xem trước).
import { describe, expect, it } from 'vitest';
import { dmy, isBackfill, joinNotes, maxDate, NOTES_MAX_LENGTH, truncateNotes } from '../../src/modules/import/domain/importChanges.js';
import type { RowIssue } from '../../src/modules/import/domain/rowIssue.js';
import { fileIssueToDetail, toPreview, type ImportAnalysis } from '../../src/modules/import/services/import-analysis.js';
import { countErrorRows, issueToDetail } from '../../src/modules/import/services/master-data-analysis.js';

describe('isBackfill (BR-38)', () => {
  it('ngày chốt cũ hơn ngày mới nhất → nạp bù', () => {
    expect(isBackfill('2026-10-05', '2026-10-08')).toBe(true);
  });

  it('AC-SUP-04.3: nạp lại ĐÚNG ngày mới nhất, hoặc ngày mới hơn → không phải nạp bù', () => {
    expect(isBackfill('2026-10-08', '2026-10-08')).toBe(false);
    expect(isBackfill('2026-10-09', '2026-10-08')).toBe(false);
  });

  it('chưa có dữ liệu (latest null) hoặc chưa biết ngày của file → không phải nạp bù', () => {
    expect(isBackfill('2026-10-05', null)).toBe(false);
    expect(isBackfill(null, '2026-10-08')).toBe(false);
  });
});

describe('maxDate', () => {
  it('lấy ngày lớn nhất, bỏ null (bộ 5 file: ngày lớn nhất của 5 loại)', () => {
    expect(maxDate(['2026-10-05', null, '2026-10-08', '2026-10-07'])).toBe('2026-10-08');
  });

  it('không có ngày nào → null', () => {
    expect(maxDate([null, null])).toBeNull();
    expect(maxDate([])).toBeNull();
  });
});

describe('dmy, truncateNotes, joinNotes', () => {
  it('YYYY-MM-DD → dd/mm/yyyy', () => {
    expect(dmy('2026-10-05')).toBe('05/10/2026');
  });

  it('truncateNotes: vừa thì giữ, quá thì cắt còn đúng giới hạn và kết thúc bằng "…"', () => {
    expect(truncateNotes('abc', 5)).toBe('abc');
    expect(truncateNotes('abcdef', 5)).toBe('abcd…');
    expect(truncateNotes('x'.repeat(NOTES_MAX_LENGTH + 10))).toHaveLength(NOTES_MAX_LENGTH);
  });

  it('joinNotes: nối ghi chú, bỏ phần rỗng, không có gì → null', () => {
    expect(joinNotes('Bỏ qua 1 dòng', 'Nạp bù (mới nhất 08/10/2026)')).toBe('Bỏ qua 1 dòng; Nạp bù (mới nhất 08/10/2026)');
    expect(joinNotes(null, 'Nạp bù')).toBe('Nạp bù');
    expect(joinNotes('Tuần 41', undefined)).toBe('Tuần 41');
    expect(joinNotes(null, null)).toBeNull();
    expect(joinNotes('', '')).toBeNull();
  });
});

describe('RowIssue → vị trí lỗi đọc được', () => {
  it('issueToDetail: sheet · dòng · cột; lỗi cấp sheet không có dòng', () => {
    expect(issueToDetail({ sheet: 'Items', row: 4, column: 'UOM', message: 'sai' })).toEqual({ field: 'Items · dòng 4 · UOM', message: 'sai' });
    expect(issueToDetail({ sheet: 'Plants', message: 'Thiếu sheet' })).toEqual({ field: 'Plants', message: 'Thiếu sheet' });
  });

  it('fileIssueToDetail: thêm tên file đứng đầu', () => {
    expect(fileIssueToDetail('On Hand.xlsx', { sheet: 'SOH', row: 3, column: 'SOH', message: 'x' })).toEqual({ field: 'On Hand.xlsx · SOH · dòng 3 · SOH', message: 'x' });
  });

  it('countErrorRows: một dòng nhiều lỗi tính một; lỗi cấp sheet không tính dòng; cùng số dòng khác sheet là hai', () => {
    const errors: RowIssue[] = [
      { sheet: 'A', row: 2, column: 'x', message: '' },
      { sheet: 'A', row: 2, column: 'y', message: '' },
      { sheet: 'A', row: 3, message: '' },
      { sheet: 'B', row: 2, message: '' },
      { sheet: 'A', message: 'thiếu cột' },
    ];
    expect(countErrorRows(errors)).toBe(3);
  });
});

describe('toPreview', () => {
  const analysis: ImportAnalysis = {
    batchType: 'MOVEMENT',
    fileName: 'f.xlsx',
    checksum: 'a'.repeat(64),
    snapshotDate: '2026-10-05',
    cutoffDate: '2026-10-06',
    totalRows: 4,
    validRows: 0,
    skippedRows: 0,
    errors: [
      { sheet: 'INV46', row: 3, column: 'Closed Onhand Qty', message: 'Phải là số' },
      { sheet: 'INV46', row: 3, column: 'UOM', message: 'Ô bắt buộc đang trống' },
    ],
    warnings: [],
  };

  it('có lỗi → canCommit false, errorRows đếm theo dòng (hai lỗi cùng dòng 3 = 1 dòng), không lộ checksum', () => {
    const p = toPreview(analysis, null);
    expect(p).toMatchObject({ canCommit: false, errorRows: 1, validRows: 0, totalRows: 4 });
    expect(JSON.stringify(p)).not.toContain('aaaaaaaa');
  });

  it('không lỗi → canCommit true; Forecast kèm periodMonth', () => {
    const p = toPreview({ ...analysis, errors: [], validRows: 4, batchType: 'FORECAST' }, { batchId: 3, importedAt: '2026-10-06T00:00:00.000Z' }, '2026-10-01');
    expect(p).toMatchObject({ canCommit: true, errorRows: 0, periodMonth: '2026-10-01', alreadyImported: { batchId: 3 } });
  });
});
