// AC-POS-01.72, .73 (chủ dự án duyệt 28/11/2026): màn Vị thế lọc nhiều mức và lọc "Có tồn khóa". filterRows (hàm thuần), toggleLevel / parseLevels
// của client, kiểm tĩnh giao diện (URL, thẻ, ô chọn nhiều) và mô tả Swagger của sort (AC-POS-01.71).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { filterRows } from '../../src/modules/position/services/position-query.js';
import type { PositionRow } from '../../src/modules/position/services/position-row.js';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
const load = <T>(rel: string): Promise<T> => import(pathToFileURL(path.join(clientSrc, rel)).href) as Promise<T>;

const row = (materialCode: string, level: PositionRow['level'], blockedKg: number, factoryId = 1) =>
  ({ factoryId, materialCode, materialName: `NL ${materialCode}`, category: 'Premix', materialGroup: 'Premix', level, blockedKg, dataWarnings: [] }) as unknown as PositionRow;
const ROWS = [
  row('1', 'CRITICAL', 100),
  row('2', 'CRITICAL', 0),
  row('3', 'WARNING', 0.5),
  row('4', 'BALANCED', 0),
  row('5', 'NO_DEMAND', 20, 2),
];
const codes = (rows: PositionRow[]) => rows.map((r) => r.materialCode);

describe('AC-POS-01.72: filterRows nhiều mức', () => {
  it('cặp thuộc một trong các mức; một mức; bỏ trống hoặc mảng rỗng = mọi mức', () => {
    expect(codes(filterRows(ROWS, { level: ['CRITICAL', 'WARNING'] }))).toEqual(['1', '2', '3']);
    expect(codes(filterRows(ROWS, { level: ['BALANCED'] }))).toEqual(['4']);
    expect(codes(filterRows(ROWS, {}))).toEqual(['1', '2', '3', '4', '5']);
    expect(codes(filterRows(ROWS, { level: [] }))).toEqual(['1', '2', '3', '4', '5']);
    expect(filterRows(ROWS, { level: ['OVERSTOCK'] })).toEqual([]);
  });
});

describe('AC-POS-01.73: filterRows "Có tồn khóa"', () => {
  it('blocked = true chỉ giữ cặp blockedKg > 0 (kể cả 0,5 kg); false hoặc bỏ trống không lọc', () => {
    expect(codes(filterRows(ROWS, { blocked: true }))).toEqual(['1', '3', '5']);
    expect(filterRows(ROWS, { blocked: false })).toHaveLength(5);
    expect(filterRows(ROWS, { blocked: undefined })).toHaveLength(5);
  });

  it('cộng dồn với mức, nhà máy, ô tìm; dòng giữ nguyên mức (chỉ lọc hiển thị, BR-10)', () => {
    expect(codes(filterRows(ROWS, { blocked: true, level: ['CRITICAL', 'WARNING'] }))).toEqual(['1', '3']);
    expect(codes(filterRows(ROWS, { blocked: true, factoryId: 2 }))).toEqual(['5']);
    expect(codes(filterRows(ROWS, { blocked: true, level: ['CRITICAL', 'WARNING'], search: 'nl 3' }))).toEqual(['3']);
    expect(filterRows(ROWS, { blocked: true, level: ['CRITICAL'] })[0]).toBe(ROWS[0]);
  });
});

type LevelModule = {
  toggleLevel: (current: readonly string[], level: string) => string[];
  parseLevels: (value: string | null | undefined) => string[];
};

describe('AC-POS-01.72: lựa chọn mức ở giao diện', () => {
  it('toggleLevel thêm mức chưa chọn, bỏ mức đang chọn, luôn theo thứ tự thẻ, không đổi mảng cũ', async () => {
    const { toggleLevel } = await load<LevelModule>('ui/levelStyle.ts');
    expect(toggleLevel([], 'WARNING')).toEqual(['WARNING']);
    const two = toggleLevel(['WARNING'], 'CRITICAL');
    expect(two, 'bấm sau vẫn đứng đúng thứ tự thẻ').toEqual(['CRITICAL', 'WARNING']);
    expect(toggleLevel(two, 'WARNING')).toEqual(['CRITICAL']);
    expect(toggleLevel(['CRITICAL'], 'CRITICAL')).toEqual([]);
    expect(two).toEqual(['CRITICAL', 'WARNING']);
  });

  it('parseLevels đọc chuỗi trên URL: bỏ giá trị lạ, trùng, khoảng trắng; rỗng → không mức nào', async () => {
    const { parseLevels } = await load<LevelModule>('ui/levelStyle.ts');
    expect(parseLevels('WARNING, CRITICAL,XANH,CRITICAL')).toEqual(['CRITICAL', 'WARNING']);
    expect(parseLevels('NO_DEMAND')).toEqual(['NO_DEMAND']);
    expect([parseLevels(''), parseLevels(null), parseLevels(undefined), parseLevels('critical')]).toEqual([[], [], [], []]);
  });

  it('level và blocked đọc từ URL mỗi lần vẽ và ghi bằng replace; bảng, hàng tổng, Excel dùng cùng bộ lọc; số trên thẻ không đổi theo lựa chọn', () => {
    const page = read('position/PositionPage.tsx');
    expect(page).toContain("level: parseLevels(params.get('level')).join(',')");
    expect(page).toContain("blocked: params.get('blocked') === 'true' ? 'true' : ''");
    expect(page).toContain('const { level: urlLevel, blocked: urlBlocked } = filtersFromUrl(params);');
    expect(page).toContain('setParams(next, { replace: true })');
    expect(page).toContain('toQueryString(query, { ...filters })');
    expect(page).toContain('toQueryString({ ...DEFAULT_TABLE_QUERY, search: query.search }, { ...filters })');
    expect(page).toContain('exportPosition(queryString');
    expect(page, 'thẻ đếm theo ngày chốt, nhà máy, Category, Nhóm').toContain("['snapshotDate', 'factoryId', 'category', 'materialGroup'] as const");
    expect(page, 'ô Mức và dải thẻ ghi cùng một chỗ').toContain("onChange={(next) => setUrlFilter('level', next.join(','))}");
    expect(page).toContain('selected={levels}');
    expect(page).toContain('active={levels}');
    expect(page, 'không lọc dòng ở giao diện').not.toMatch(/rows\.(reduce|filter)\(/);
  });

  it('ô chọn nhiều: checkbox, aria, nhãn Tất cả / tên mức / n mức, Esc trả focus, phím mũi tên', () => {
    const multi = read('ui/MultiSelect.tsx');
    expect(multi).toContain('type="checkbox"');
    expect(multi).toContain('aria-haspopup="dialog"');
    expect(multi).toContain('aria-expanded={open}');
    expect(multi).toContain('picked.length === 0 ? allLabel : picked.length === 1 ? picked[0].label : countLabel(picked.length)');
    expect(multi).toContain("e.key === 'Escape'");
    expect(multi).toContain('close(true)');
    expect(multi).toContain("e.key === 'ArrowDown'");
    const messages = read('i18n/messages/position.ts');
    expect(messages.match(/levelCount: \(n: string\)/g)?.length, 'có chữ vi và en').toBe(2);
  });

  it('AC-POS-01.73: thẻ "Tồn bị khóa" là nút bật/tắt, tên đọc "Có tồn khóa" (khác cờ "Khóa vượt SOH"), vẫn hiện khi không có số', () => {
    const strip = read('ui/LevelStrip.tsx');
    expect(strip).toMatch(/<button type="button" data-strip-toggle aria-pressed=\{pressed\}/);
    expect(strip).toContain('aria-label={`${filterName}: ${label} ${loading ? t.common.loading : value}`}'); // đang tải đọc "Đang tải…" (AC-POS-01.79)
    const page = read('position/PositionPage.tsx');
    expect(page).toContain("onToggle={() => setUrlFilter('blocked', filters.blocked === 'true' ? '' : 'true')}");
    expect(page).toContain("value={summary ? `${kg(summary.blocked.kg)} kg` : t.position.dash}");
    expect(page, 'không còn ẩn thẻ khi thiếu quyền dashboard.view').not.toContain('{summary && <Strip');
    const messages = read('i18n/messages/position.ts');
    expect(messages).toContain("blockedFilter: 'Có tồn khóa'");
    expect(messages).toContain("blockedFilter: 'Has blocked stock'");
  });

  it('AC-POS-01.15, .73: "Bộ lọc (n)" đếm Mức là một dù chọn mấy mức, "Có tồn khóa" là một', async () => {
    const { countActiveFilters } = await load<{ countActiveFilters: (f: object, ignore?: readonly string[]) => number }>('ui/filterCount.ts');
    const none = { snapshotDate: '', factoryId: '', category: '', materialGroup: '', level: '', flag: '', blocked: '' };
    expect(countActiveFilters({ ...none, level: 'CRITICAL,WARNING' }, ['snapshotDate'])).toBe(1);
    expect(countActiveFilters({ ...none, level: 'CRITICAL,WARNING', blocked: 'true' }, ['snapshotDate'])).toBe(2);
  });
});

// Bề rộng thật chỉ đo được ở trình duyệt (mô tả PR); ca này giữ đúng cách sửa: hàng tổng được xuống dòng, dòng dữ liệu thì không.
describe('AC-POS-01.74: hàng tổng không làm bảng tràn ngang (cột ghim không che tiêu đề)', () => {
  it('chỉ hàng tổng cho "TT …" và "KH …" xuống dòng; dòng dữ liệu giữ một dòng (AC-POS-01.59)', () => {
    const ui = read('position/positionUi.tsx');
    expect(ui).toContain('wrapSub = false');
    expect(ui).toContain('<span className="flex flex-wrap justify-end gap-x-2">');
    expect(ui.match(/<span className="whitespace-nowrap">\{(actual|plan)\}<\/span>/g)).toHaveLength(2);
    const page = read('position/PositionPage.tsx');
    expect(page).toContain('stdDailyKg={S.stdDailyKg} wrapSub />');
    expect(page).toContain('stdDailyKg={r.stdDailyKg} />');
    expect(page.match(/wrapSub/g)).toHaveLength(1);
  });

  it('cột ghim vẫn có nền đặc, lớp trên ô tiêu đề thường, cắt chữ tại vạch cột', () => {
    const table = read('ui/DataTable.tsx');
    expect(table).toContain("cls: `sticky overflow-hidden ${head ? `z-25 ${headBg}` : 'z-10 bg-inherit'}");
  });
});

describe('AC-POS-01.71: mô tả Swagger của sort', () => {
  it('mặc định ghi factoryCode, không còn "mức nặng trước"', () => {
    const dto = readFileSync(path.resolve(__dirname, '../../src/modules/position/dto/position.dto.ts'), 'utf8');
    expect(dto).toContain("enum: POSITION_SORT_COLUMNS, default: 'factoryCode'");
    expect(dto).not.toContain('Mặc định: mức nặng trước');
  });
});
