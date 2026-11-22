// Giao diện file chốt dự báo (TASK-du-bao-chot PR-C; US-SUP-11, AC-SUP-11.1 → .6 tầng UI; AC-POS-01.20 nhãn nguồn). Client không có bộ chạy
// component riêng, nên test theo thông lệ của dự án: logic thuần import thẳng từ client/src, phần React kiểm bằng quét mã nguồn
// (hợp đồng với API, quyền, hộp xác nhận, aria, i18n). Hành vi API kiểm ở tests/e2e/forecast-selection.e2e.test.ts.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  actionOf,
  defaultEffectiveDate,
  defaultMonthFilter,
  disabledReason,
  isEditableMonth,
  isPin,
  monthLabel,
  nextMonthStart,
  selectionBody,
} from '../../../client/src/imports/forecastVersionLogic.js';
import { en as enImports, vi as viImports } from '../../../client/src/i18n/messages/imports.js';
import { en as enPosition, vi as viPosition } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8');
const C = '2026-10-25';

describe('AC-SUP-11.6: lý do tắt nút "Chọn làm file chốt" (Q-070, Q-074)', () => {
  const row = (periodMonth: string, versionDate: string, selectable = false) => ({ periodMonth, versionDate, selectable });

  it('bật được thì không có lý do', () => expect(disabledReason(row('2026-10-01', '2026-10-20', true), C)).toBeNull());
  it('chưa nạp ngày chốt nào', () => expect(disabledReason(row('2026-10-01', '2026-10-20'), null)).toBe('NO_SNAPSHOT'));
  it('tháng đã qua hoặc quá tháng sau chỉ để xem', () => {
    expect(disabledReason(row('2026-09-01', '2026-09-09'), C)).toBe('MONTH');
    expect(disabledReason(row('2026-12-01', '2026-10-01'), C)).toBe('MONTH');
  });
  it('ngày bản sau ngày chốt mới nhất', () => expect(disabledReason(row('2026-11-01', '2026-11-06'), C)).toBe('AFTER_SNAPSHOT'));
  it('không rơi vào hai trường hợp trên mà API vẫn tắt → lý do chung', () => expect(disabledReason(row('2026-10-01', '2026-10-20'), C)).toBe('UNKNOWN'));
});

describe('tháng chọn được (Q-070)', () => {
  it('tháng của ngày chốt mới nhất và tháng sau; qua năm', () => {
    expect(isEditableMonth('2026-10-01', C)).toBe(true);
    expect(isEditableMonth('2026-11-01', C)).toBe(true);
    expect(isEditableMonth('2026-09-01', C)).toBe(false);
    expect(isEditableMonth('2027-01-01', '2026-12-30')).toBe(true);
    expect(nextMonthStart('2026-12-01')).toBe('2027-01-01');
    expect(isEditableMonth('2026-10-01', null)).toBe(false);
  });
});

describe('AC-SUP-11.2: ngày hiệu lực hiển thị trong hộp xác nhận (BR-57)', () => {
  it('= max(ngày chốt mới nhất, ngày 1 của tháng)', () => {
    expect(defaultEffectiveDate(C, '2026-10-01')).toBe('2026-10-25');
    expect(defaultEffectiveDate(C, '2026-11-01')).toBe('2026-11-01');
  });
  it('yêu cầu gửi lên không kèm effectiveDate (server tự quyết), tháng dạng YYYY-MM, về mặc định = versionDate null', () => {
    const row = { periodMonth: '2026-10-01', factoryId: 2, versionDate: '2026-10-02' };
    expect(selectionBody(row, 'SELECT')).toEqual({ periodMonth: '2026-10', factoryId: 2, versionDate: '2026-10-02' });
    expect(selectionBody(row, 'RESET')).toEqual({ periodMonth: '2026-10', factoryId: 2, versionDate: null });
    expect(selectionBody(row, 'SELECT')).not.toHaveProperty('effectiveDate');
  });
  it('dòng đang "Đã chọn" có nút Về mặc định, dòng khác có nút Chọn làm file chốt', () => {
    expect(actionOf('SELECTED')).toBe('RESET');
    expect(actionOf('DEFAULT')).toBe('SELECT');
    expect(actionOf(null)).toBe('SELECT');
  });
  it('dòng đang Mặc định: nút là "Ghim file này" (giữ số hiện tại, file nạp sau không thay được); dòng khác: "Chọn làm file chốt"', () => {
    expect(isPin('DEFAULT')).toBe(true);
    expect(isPin('SELECTED')).toBe(false);
    expect(isPin(null)).toBe(false);
    expect(viImports.forecast.versions.pin).toBe('Ghim file này');
    expect(viImports.forecast.versions.confirm.pinBody('BD', '10/2026', '30/10/2026', 'f.xlsx')).toContain('kể cả khi sau này nạp file mới hơn');
    expect(enImports.forecast.versions.pin).toBe('Pin this file');
  });
  it('nhãn tháng MM/YYYY', () => expect(monthLabel('2026-10-01')).toBe('10/2026'));
});

describe('AC-SUP-11.2: nội dung hộp xác nhận VI/EN nêu tháng, nhà máy, file, ngày hiệu lực và hệ quả', () => {
  const v = viImports.forecast.versions;
  const e = enImports.forecast.versions;
  it('tiếng Việt', () => {
    expect(v.confirm.selectBody('BD', '10/2026', '02/10/2026', 'file.xlsx')).toBe('Nhà máy BD, tháng 10/2026 sẽ dùng file dự báo ngày 02/10/2026 (file.xlsx) làm file chốt.');
    expect(v.confirm.effective('25/10/2026')).toBe('Có hiệu lực từ ngày 25/10/2026.');
    expect(v.confirm.impact('BD', '25/10/2026')).toContain('Số dự báo của BD thay đổi từ ngày 25/10/2026');
    expect(v.confirm.impact('BD', '25/10/2026')).toContain('Các nhà máy khác và các ngày chốt trước ngày 25/10/2026 không đổi');
    expect(v.confirm.resetBody('BD', '10/2026')).toContain('file mặc định');
  });
  it('tiếng Anh', () => {
    expect(e.confirm.selectBody('BD', '10/2026', '02/10/2026', 'file.xlsx')).toContain('Factory BD, month 10/2026');
    expect(e.confirm.impact('BD', '25/10/2026')).toContain('changes from 25/10/2026');
  });
  it('mỗi mã lỗi API có thông báo rõ, mỗi lý do tắt nút có giải thích', () => {
    for (const k of ['s400', 's403', 's404', 's409', 'other'] as const) expect(v.error[k].length).toBeGreaterThan(10);
    for (const k of ['NO_SNAPSHOT', 'MONTH', 'AFTER_SNAPSHOT', 'UNKNOWN'] as const) expect(v.disabled[k].length).toBeGreaterThan(10);
  });
  it('nhãn Đang dùng: Mặc định / Đã chọn / —', () => {
    expect(v.usage).toEqual({ DEFAULT: 'Mặc định', SELECTED: 'Đã chọn', NONE: '—' });
    expect(e.usage).toEqual({ DEFAULT: 'Default', SELECTED: 'Selected', NONE: '—' });
  });
});

describe('AC-SUP-11.1: bảng File dự báo đã nạp (mã nguồn)', () => {
  const panel = read('imports/ForecastVersionsPanel.tsx');

  it('dùng GET /imports/forecast/versions với lọc tháng + nhà máy, tìm, sắp xếp mọi cột có khóa API, phân trang qua DataTable', () => {
    expect(panel).toMatch(/listForecastVersions\(queryString/);
    expect(panel).toMatch(/toQueryString\(query, \{ month, factoryId \}\)/);
    expect(panel).toContain('<DataTable');
    for (const key of ['periodMonth', 'factoryCode', 'versionDate', 'fileName', 'importedAt', 'pairCount', 'totalKg']) expect(panel).toContain(`sortKey: '${key}'`);
    expect(read('imports/importsApi.ts')).toMatch(/\/imports\/forecast\/versions\?\$\{queryString\}/);
  });

  it('có đủ cột Tháng, Nhà máy, Ngày bản, File, Nạp (ngày + người), Số cặp, Tổng kg, Đang dùng', () => {
    for (const k of ['month', 'factory', 'versionDate', 'file', 'imported', 'pairs', 'totalKg', 'usage']) expect(panel).toContain(`v.col.${k}`);
  });

  it('"Đang dùng" và "bật được" lấy nguyên từ API (G3): giao diện không tự chọn file, không đọc VersionDate để suy usage', () => {
    expect(panel).toMatch(/r\.usage === 'SELECTED'/);
    expect(panel).toMatch(/disabledReason\(r, latest\)/);
    expect(panel).not.toMatch(/pickForecastVersion|bselectForecastb|usageOfVersion/);
  });

  it('nút ghi chỉ hiện khi có quyền import.run; ImportPage cho mọi người có import.view vào tab Forecast', () => {
    expect(panel).toMatch(/\.\.\.\(canRun \? \[\{ key: 'actions'/);
    const page = read('imports/ImportPage.tsx');
    expect(page).toMatch(/can\(user, 'import\.run'\)/);
    expect(page).toMatch(/\{ id: 'forecast', label: t\.imports\.tab\.forecast \}/);
    expect(page).toMatch(/\{active === 'forecast' && \(/);
    expect(read('imports/ForecastTab.tsx')).toMatch(/\{canRun && <ForecastUpload/);
  });

  it('AC-SUP-11.6: nút tắt kèm lời giải thích trong tooltip + biểu tượng thông tin, liên kết aria-describedby (nút tắt không nhận focus)', () => {
    expect(panel).toMatch(/disabled=\{reason !== null\}/);
    expect(panel).toMatch(/aria-describedby=\{hint \? noteId : undefined\}/);
    expect(panel).toMatch(/v\.disabled\[reason\]/);
  });

  it('bố cục gọn: dòng không xuống dòng, tên file cắt bằng dấu … kèm title đủ tên, lý do nằm trong tooltip chứ không chiếm chỗ trong ô', () => {
    expect(panel).toMatch(/max-w-36 truncate" title=\{r\.fileName\}/);
    expect(panel).not.toMatch(/whitespace-normal|min-w-\d+/);
    expect(panel).not.toMatch(/<span id=\{noteId\} className="max-w/);
    expect(panel).toMatch(/<span id=\{noteId\} className="sr-only">/);
    expect(panel).toMatch(/title=\{hint \?\? undefined\}/);
    expect(panel).toMatch(/role="img" aria-label=\{v\.whyDisabled\} title=\{hint\}/);
    expect(panel).toMatch(/dateTime\(r\.importedAt\)[\s\S]{0,200}r\.importedByUsername/); // ngày nạp + người nạp gộp một ô hai dòng
  });

  it('mặc định lọc tháng của ngày chốt mới nhất; chỉ tải bảng khi đã biết ngày chốt (khỏi tải hai lần)', () => {
    expect(defaultMonthFilter('2026-10-25')).toBe('2026-10');
    expect(defaultMonthFilter(null)).toBe('');
    expect(panel).toMatch(/setMonth\(defaultMonthFilter\(d\[0\] \?\? null\)\)/);
    expect(panel).toMatch(/ready \? listForecastVersions\(queryString, signal\)/);
  });
});

describe('AC-SUP-11.2 và AC-SUP-11.3: hộp xác nhận và lỗi API (mã nguồn)', () => {
  const panel = read('imports/ForecastVersionsPanel.tsx');

  it('chọn hoặc về mặc định đều qua hộp thoại xác nhận (Dialog), chỉ gọi PUT khi bấm Xác nhận', () => {
    expect(panel).toContain('<Dialog');
    expect(panel).toMatch(/onClick=\{\(\) => setPending\(\{ row: r, action \}\)\}/);
    expect(panel).toMatch(/selectForecastFinal\(\{ \.\.\.selectionBody\(row, action\)/);
    expect(read('imports/importsApi.ts')).toMatch(/apiRequest<ForecastSelection>\('PUT', '\/imports\/forecast\/selection'/);
  });

  it('lỗi 400/403/404/409 có tiêu đề riêng; 404 và 409 tải lại danh sách; 401 do AuthProvider xử lý', () => {
    expect(panel).toMatch(/status === 400 \? v\.error\.s400 : status === 403 \? v\.error\.s403 : status === 404 \? v\.error\.s404 : status === 409 \? v\.error\.s409/);
    expect(panel).toMatch(/status === 404 \|\| status === 409\) onStale\(\)/);
    expect(panel).toMatch(/role="alert"/);
  });

  it('thành công: thông báo vai trò status, tải lại bảng và nhật ký', () => {
    expect(panel).toMatch(/role="status"/);
    expect(panel).toMatch(/setVersion\(\(n\) => n \+ 1\)/);
  });

  it('nhật ký chọn dùng GET /imports/forecast/selections, mở/đóng bằng nút có aria-expanded', () => {
    expect(panel).toMatch(/aria-expanded=\{logOpen\}/);
    expect(read('imports/ForecastSelectionLog.tsx')).toMatch(/listForecastSelections\(queryString/);
    expect(read('imports/importsApi.ts')).toMatch(/\/imports\/forecast\/selections\?\$\{queryString\}/);
  });

  it('bảng cuộn ngang trong khung (DataTable) và dùng token màu của dự án, không mã màu cố định', () => {
    for (const f of ['imports/ForecastVersionsPanel.tsx', 'imports/ForecastSelectionLog.tsx', 'imports/forecastVersionLogic.ts']) expect(read(f)).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(/);
    expect(read('ui/StickyTableFrame.tsx')).toMatch(/overflow-x-auto/);
  });
});

describe('AC-POS-01.20: nhãn nguồn dự báo ở Vị thế và chi tiết cặp', () => {
  it('chi tiết cặp: "Dự báo theo file ngày … (mặc định / đã chọn)" VI và EN', () => {
    expect(viPosition.detail.usage.forecastSource.DEFAULT('02/10/2026')).toBe('Dự báo theo file ngày 02/10/2026 (mặc định)');
    expect(viPosition.detail.usage.forecastSource.SELECTED('02/10/2026')).toBe('Dự báo theo file ngày 02/10/2026 (đã chọn)');
    expect(enPosition.detail.usage.forecastSource.DEFAULT('02/10/2026')).toBe('Forecast from the file dated 02/10/2026 (default)');
    expect(enPosition.detail.usage.forecastSource.SELECTED('02/10/2026')).toBe('Forecast from the file dated 02/10/2026 (selected)');
  });

  it('PositionDetailBody dùng forecastSource do API trả; cột Dự báo tháng dùng ForecastCell có tooltip', () => {
    expect(read('position/PositionDetailBody.tsx')).toMatch(/d\.usage\.forecastSource\[p\.forecastSource\]\(date\(p\.forecastVersionDate\)\)/);
    expect(read('position/PositionPage.tsx')).toMatch(/<ForecastCell\s+kg=\{kg\(r\.forecastMonthKg\)\}\s+source=\{r\.forecastSource\}\s+versionDate=\{r\.forecastVersionDate\}/);
    const ui = read('position/positionUi.tsx');
    expect(ui).toMatch(/export function ForecastCell/);
    expect(ui).toMatch(/title=\{text\}/);
    expect(read('position/positionApi.ts')).toMatch(/forecastSource: 'DEFAULT' \| 'SELECTED' \| null/);
  });
});
