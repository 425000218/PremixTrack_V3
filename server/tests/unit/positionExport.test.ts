// US-POS-03 (xuất Excel vị thế): hàm thuần dựng bảng (domain/positionExport) và lớp ghi file thật (infrastructure/excel). Không cần CSDL.
import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { formatDateTimeIn } from '../../src/common/time/format-datetime.js';
import { buildPositionSheet, DEFAULT_EXPORT_COLUMNS, exportFileName, type ExportableRow } from '../../src/modules/position/domain/positionExport.js';
import { buildPositionWorkbook, DATE_FORMAT, excelSerial } from '../../src/modules/position/infrastructure/excel/position-workbook.js';

const row = (over: Partial<ExportableRow> = {}): ExportableRow => ({
  factoryCode: 'BD',
  materialCode: '3300801',
  materialName: 'Bột mì',
  category: 'Premix',
  materialGroup: 'A',
  level: 'CRITICAL',
  doi: 4.2,
  stockoutDate: '2026-10-09',
  coverDoi: 6.5,
  needByDate: null,
  orderByDate: '2026-10-01',
  sohKg: 12500,
  blockedKg: 500,
  availableKg: 12000,
  dailyKg: 2857.1,
  inTransitKg: 0,
  poPendingKg: 3000,
  usageProgressPct: null,
  delivery7dKg: 0,
  prevMonthUsageKg: null,
  mtdUsageKg: null,
  forecastMonthKg: null,
  demandMonthKg: null,
  dataWarnings: [],
  poLateAge: null,
  usageDeviation: null,
  ...over,
});
const base = { lang: 'vi' as const, snapshotDate: '2026-10-05', exportedAtText: '14/11/2026 15:30' };

describe('buildPositionSheet (AC-POS-03.1, AC-POS-03.2)', () => {
  it('AC-POS-03.1: tiêu đề cột theo ngôn ngữ, đúng thứ tự cột được chọn; hàng đầu có ngày chốt và thời điểm xuất', () => {
    const vi = buildPositionSheet({ ...base, rows: [row()], columns: ['materialCode', 'level', 'doi'] });
    expect(vi.header).toEqual(['Mã NL', 'Mức', 'DOI (ngày)']);
    expect(vi.info).toEqual([
      { kind: 'text', value: 'Ngày chốt' },
      { kind: 'date', value: '2026-10-05' },
      { kind: 'text', value: 'Xuất lúc' },
      { kind: 'text', value: '14/11/2026 15:30' },
    ]);
    const en = buildPositionSheet({ ...base, lang: 'en', rows: [row()], columns: ['doi', 'materialCode'] });
    expect(en.header).toEqual(['DOI (days)', 'Material code']);
    expect(en.info[0]).toEqual({ kind: 'text', value: 'Snapshot date' });
  });

  it('AC-POS-03.1: không chọn cột nào thì dùng cột mặc định; giữ nguyên thứ tự dòng đưa vào', () => {
    const sheet = buildPositionSheet({ ...base, columns: [], rows: [row({ materialCode: 'A' }), row({ materialCode: 'B' })] });
    expect(sheet.header).toHaveLength(DEFAULT_EXPORT_COLUMNS.length);
    expect(sheet.body.map((r) => (r[1] as { value: string }).value)).toEqual(['A', 'B']);
  });

  it('AC-POS-03.1: tên file theo ngày chốt', () => {
    expect(exportFileName('2026-10-05')).toBe('vi-the-20261005.xlsx');
  });

  it('AC-POS-03.2: số là ô số, ngày là ô ngày, giá trị rỗng là ô trống (không thành 0)', () => {
    const sheet = buildPositionSheet({ ...base, rows: [row()], columns: ['sohKg', 'doi', 'stockoutDate', 'needByDate', 'mtdUsageKg'] });
    expect(sheet.body[0]).toEqual([
      { kind: 'number', value: 12500 },
      { kind: 'number', value: 4.2 },
      { kind: 'date', value: '2026-10-09' },
      { kind: 'empty' },
      { kind: 'empty' },
    ]);
  });

  it('AC-POS-03.2: mức và cờ ghi chữ theo ngôn ngữ, cờ kèm tuổi PO và % lệch như màn hình', () => {
    const r = row({
      level: 'OVERSTOCK',
      dataWarnings: ['PO_LATE_RECEIPT', 'USAGE_DEVIATION', 'MISSING_SOH'],
      poLateAge: { months: 3, days: 4 },
      usageDeviation: { direction: 'UP', percent: 12.5 },
    });
    const vi = buildPositionSheet({ ...base, rows: [r], columns: ['level', 'dataWarnings'] });
    expect(vi.body[0]).toEqual([
      { kind: 'text', value: 'Tồn dư' },
      { kind: 'text', value: 'PO trễ hạn nhận (3 tháng 4 ngày); Tiêu hao lệch dự báo: tăng 12,5%; Thiếu SOH' },
    ]);
    const en = buildPositionSheet({ ...base, lang: 'en', rows: [r], columns: ['level', 'dataWarnings'] });
    expect(en.body[0]).toEqual([
      { kind: 'text', value: 'Overstock' },
      { kind: 'text', value: 'Late PO receipt (3 mo 4 d); Usage deviates from forecast: up 12.5%; Missing SOH' },
    ]);
    expect(buildPositionSheet({ ...base, rows: [row()], columns: ['dataWarnings'] }).body[0]).toEqual([{ kind: 'empty' }]);
  });
});

describe('buildPositionWorkbook (AC-POS-03.2, AC-POS-03.4)', () => {
  const read = (sheet: ReturnType<typeof buildPositionSheet>) => XLSX.read(buildPositionWorkbook(sheet), { type: 'buffer', cellNF: true });

  it('AC-POS-03.2: file đọc lại được: số là ô số, ngày là ô số có định dạng ngày, chữ là ô chữ; hàng 1 thông tin, hàng 2 tiêu đề', () => {
    const wb = read(buildPositionSheet({ ...base, rows: [row()], columns: ['materialCode', 'sohKg', 'stockoutDate', 'level'] }));
    const ws = wb.Sheets[wb.SheetNames[0]];
    expect(wb.SheetNames[0]).toBe('Vi the');
    expect(ws.A1.v).toBe('Ngày chốt');
    expect(ws.B1).toMatchObject({ t: 'n', v: excelSerial('2026-10-05') });
    expect(ws.D1.v).toBe('14/11/2026 15:30');
    expect(ws.A2.v).toBe('Mã NL');
    expect(ws.A3).toMatchObject({ t: 's', v: '3300801' });
    expect(ws.B3).toMatchObject({ t: 'n', v: 12500 });
    expect(ws.C3).toMatchObject({ t: 'n', v: excelSerial('2026-10-09') });
    expect(ws.C3.z).toBe(DATE_FORMAT);
    expect(ws.D3).toMatchObject({ t: 's', v: 'Nguy cấp' });
  });

  it('AC-POS-03.2: số ngày Excel đúng mốc (2026-10-05 = 46300; 1900-03-01 = 61)', () => {
    expect(excelSerial('2026-10-05')).toBe(46300);
    expect(excelSerial('1900-03-01')).toBe(61);
  });

  it.each(['=1+1', '+84 123', '-5', '@SUM(A1)', '=HYPERLINK("http://x","y")'])('AC-POS-03.4: ô chữ bắt đầu bằng ký tự công thức ghi dạng chữ, không có công thức: %s', (text) => {
    const wb = read(buildPositionSheet({ ...base, rows: [row({ materialName: text })], columns: ['materialName'] }));
    const cell = wb.Sheets[wb.SheetNames[0]].A3;
    expect(cell.t).toBe('s');
    expect(cell.v).toBe(text);
    expect(cell.f).toBeUndefined();
  });

  it('AC-POS-03.4: bảng không có dòng nào vẫn là file hợp lệ (hàng thông tin và tiêu đề)', () => {
    const wb = read(buildPositionSheet({ ...base, rows: [], columns: ['materialCode'] }));
    expect(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 })).toHaveLength(2);
  });
});

describe('formatDateTimeIn (AC-POS-03.1, G9)', () => {
  it('AC-POS-03.1: dd/MM/yyyy HH:mm theo múi giờ ứng dụng, qua nửa đêm UTC vẫn đúng ngày địa phương', () => {
    expect(formatDateTimeIn('Asia/Ho_Chi_Minh', new Date('2026-11-14T08:30:00Z'))).toBe('14/11/2026 15:30');
    expect(formatDateTimeIn('Asia/Ho_Chi_Minh', new Date('2026-11-14T18:05:00Z'))).toBe('15/11/2026 01:05');
    expect(formatDateTimeIn('UTC', new Date('2026-11-14T00:00:00Z'))).toBe('14/11/2026 00:00');
  });
});
