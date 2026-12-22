// Cột "Dự báo" của bảng Vị thế hiện nhu cầu tháng ĐANG DÙNG để tính (AC-POS-01.120 → .126, chủ dự án duyệt 22/12/2026):
// cặp có số sửa tay (BR-05a, kể cả 0) hiện số sửa tay + nhãn "Sửa tay" + số của file. Chỉ đổi hiển thị, không đổi công thức.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { buildPositionSheet, type ExportableRow } from '../../src/modules/position/domain/positionExport.js';
import { summarizePositions, type SummarizableRow } from '../../src/modules/position/domain/positionSummary.js';
import { POSITION_SORT_COLUMNS, sortRows } from '../../src/modules/position/services/position-query.js';
import type { PositionRow } from '../../src/modules/position/services/position-row.js';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replaceAll('\r\n', '\n');
const load = async <T>(rel: string) => (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, rel)).href)) as T;

const { manualFileText } = await load<{
  manualFileText(o: number | null, f: number | null, format: (v: number) => string, dash: string): string | undefined;
}>('position/positionColumns.ts');
const page = read('position/PositionPage.tsx');
const ui = read('position/positionUi.tsx');
const msg = read('i18n/messages/position.ts');

const row = (over: Partial<SummarizableRow>): SummarizableRow => ({
  sohKg: 0, blockedKg: 0, availableKg: 0, prevMonthUsageKg: null, mtdUsageKg: null, forecastMonthKg: null, demandMonthKg: null,
  dailyKgExact: 0, actualDailyKg: 0, stdDailyKg: null, inTransitKg: 0, delivery7dKg: 0, poPendingKg: 0, ...over,
});

describe('AC-POS-01.120: hàng tổng Σ cộng nhu cầu tháng đang dùng', () => {
  it('AC-POS-01.120: dòng sửa tay (1.500 thay 1.102), dòng không sửa, sửa tay 0, dòng sửa tay không có dự báo, dòng trống', () => {
    const s = summarizePositions(
      [
        row({ forecastMonthKg: 1102, demandMonthKg: 1500, mtdUsageKg: 535 }), // sửa tay
        row({ forecastMonthKg: 400, demandMonthKg: 400, mtdUsageKg: 100 }), // không sửa
        row({ forecastMonthKg: 700, demandMonthKg: 0 }), // sửa tay 0
        row({ forecastMonthKg: null, demandMonthKg: 250.5 }), // sửa tay, file không có
        row({}),
      ],
      '2026-11-25',
    );
    expect(s.demandMonthKg).toBe(2150.5); // 1500 + 400 + 0 + 250,5
    expect(s.forecastMonthKg).toBe(2202); // giữ nguyên nghĩa cũ: 1102 + 400 + 700
    expect(s.usagePct).toBe(33.4); // (535 + 100) ÷ (1500 + 400): công thức không đổi
  });

  it('AC-POS-01.120: hàng tổng hiện số server trả, giao diện không cộng (G3)', () => {
    expect(page).toContain('kg={kg(S.demandMonthKg)}');
    expect(page).not.toContain('S.forecastMonthKg');
  });
});

describe('AC-POS-01.121 → .123: ô của dòng', () => {
  const format = (v: number) => v.toLocaleString('en-US');

  it('AC-POS-01.121: có sửa tay → dòng "File:" mang số của file; số chính là demandMonthKg, có nhãn "Sửa tay"', () => {
    expect(manualFileText(1500, 1102, format, '—')).toBe('1,102');
    expect(page).toMatch(/<ForecastCell\s+kg=\{kg\(r\.demandMonthKg\)\}/);
    expect(page).toContain('manualFileKg={manualFileText(r.demandOverrideKg, r.forecastMonthKg, kg, t.position.dash)}');
    expect(ui).toContain('t.position.page.col.manualTag');
    expect(ui).toContain('t.position.page.col.fileForecastLine(manualFileKg)');
    for (const text of ["manualTag: 'Sửa tay'", "manualTag: 'Manual'", 'fileForecastLine: (v: string) => `File: ${v}`']) expect(msg).toContain(text);
  });

  it('AC-POS-01.122: sửa tay bằng 0 vẫn là sửa tay; file không có dự báo → "—"', () => {
    expect(manualFileText(0, 1102, format, '—')).toBe('1,102');
    expect(manualFileText(0, null, format, '—')).toBe('—');
    expect(manualFileText(1500, null, format, '—')).toBe('—');
    expect(manualFileText(1500, 0, format, '—'), 'file ghi 0 khác với không có').toBe('0');
  });

  it('AC-POS-01.123: không sửa tay → không có dòng "File:" và không có nhãn; giữ nhãn "file đã chọn"', () => {
    expect(manualFileText(null, 1102, format, '—')).toBeUndefined();
    expect(manualFileText(null, null, format, '—')).toBeUndefined();
    expect(ui).toContain('const manual = manualFileKg !== undefined;');
    expect(ui).toContain("source === 'SELECTED' && ");
  });
});

describe('AC-POS-01.124: sắp xếp theo số đang hiện', () => {
  const r = (materialCode: string, forecastMonthKg: number | null, demandMonthKg: number | null) =>
    ({ materialCode, factoryCode: 'BD', forecastMonthKg, demandMonthKg }) as PositionRow;
  const rows = [r('A', 100, 900), r('B', 500, 500), r('C', 900, 0), r('D', null, null)];
  const codes = (sort: 'demandMonthKg' | 'forecastMonthKg', order: 'asc' | 'desc') => sortRows(rows, sort, order).map((x) => x.materialCode);

  it('AC-POS-01.124: khóa chính theo nhu cầu đang dùng; URL cũ sort=forecastMonthKg vẫn theo số của file', () => {
    expect(codes('demandMonthKg', 'desc')).toEqual(['A', 'B', 'C', 'D']);
    expect(codes('demandMonthKg', 'asc')).toEqual(['C', 'B', 'A', 'D']);
    expect(codes('forecastMonthKg', 'desc')).toEqual(['C', 'B', 'A', 'D']);
    expect(POSITION_SORT_COLUMNS).toContain('forecastMonthKg');
  });

  it('AC-POS-01.124: cột giữ mã forecastMonthKg, khóa chính demandMonthKg, hai khóa phụ có nhãn VI/EN', () => {
    expect(page).toMatch(/key: 'forecastMonthKg',[\s\S]{0,400}sortKey: 'demandMonthKg',\s+altSorts: \[\{ sortKey: 'usageProgressPct', label: p\.col\.progress \}, \{ sortKey: 'forecastMonthKg', label: p\.col\.fileForecast \}\],/);
    expect(msg).toContain("fileForecast: 'Dự báo của file'");
    expect(msg).toContain("fileForecast: 'File forecast'");
  });
});

describe('AC-POS-01.125: xuất Excel khớp màn hình', () => {
  const exportRow = { forecastMonthKg: 1102, demandMonthKg: 1500, usageProgressPct: 35.7 } as ExportableRow;
  const build = (lang: 'vi' | 'en', over: Partial<ExportableRow> = {}) =>
    buildPositionSheet({ lang, snapshotDate: '2026-10-05', exportedAtText: 'x', rows: [{ ...exportRow, ...over }], columns: ['forecastMonthKg', 'demandMonthKg', 'usageProgressPct'] });

  it('AC-POS-01.125: cột nhu cầu tháng đang dùng cạnh dự báo file và Ngưỡng %, tiêu đề VI/EN, ô số', () => {
    expect(build('vi').header).toEqual(['Dự báo tháng (kg)', 'Nhu cầu tháng đang dùng (kg)', 'Ngưỡng %']);
    expect(build('en').header).toEqual(['Monthly forecast (kg)', 'Monthly demand used (kg)', 'Usage %']);
    expect(build('vi').body[0]).toEqual([{ kind: 'number', value: 1102 }, { kind: 'number', value: 1500 }, { kind: 'number', value: 35.7 }]);
    expect(build('vi', { demandMonthKg: 0, forecastMonthKg: null }).body[0].slice(0, 2)).toEqual([{ kind: 'empty' }, { kind: 'number', value: 0 }]);
  });

  it('AC-POS-01.125: cột "Dự báo" đang hiện thì xin đủ ba trường; khóa được phép gửi', () => {
    const api = read('position/positionApi.ts');
    expect(api).toContain("forecastMonthKg: ['forecastMonthKg', 'demandMonthKg', 'usageProgressPct']");
    expect(api.slice(api.indexOf('const EXPORT_COLUMN_KEYS'))).toContain("'demandMonthKg'");
  });
});

describe('AC-POS-01.126: lưu / bỏ sửa tay thì bảng phía sau nạp lại', () => {
  it('AC-POS-01.126: onChanged tăng reloadKey; bảng và hàng tổng cùng phụ thuộc reloadKey', () => {
    expect(page).toContain('onChanged={() => setReloadKey((k) => k + 1)}');
    expect(page).toContain('}, [queryString, hasData, reloadKey]);');
    expect(page).toContain('}, [totalsQuery, hasData, reloadKey]);');
  });
});
