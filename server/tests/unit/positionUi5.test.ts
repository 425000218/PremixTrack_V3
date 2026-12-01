// UI-5 "Vị thế" (chủ dự án duyệt 30/11/2026, kế hoạch UI27): AC-POS-01.78 → AC-POS-01.81.
// Cùng thông lệ với positionDetailLayout.test.ts: hàm thuần import thẳng từ client/src (đáp án tính tay); phần React kiểm bằng quét mã nguồn.
// Số đo trình duyệt (cuộn ngang, chiều cao khung, ảnh trước / sau) ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { blockOpenByDefault, JUMP_KEYS } from '../../../client/src/position/detailLogic.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';
import { countActiveFilters } from '../../../client/src/ui/filterCount.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const between = (src: string, from: string, to: string) => {
  const start = src.indexOf(from);
  expect(start, from).toBeGreaterThanOrEqual(0);
  return src.slice(start, src.indexOf(to, start));
};

const page = read('position/PositionPage.tsx');
const body = read('position/PositionDetailBody.tsx');
const block = read('position/FoldBlock.tsx');

describe('AC-POS-01.78: bốn ô lọc hay dùng hiện sẵn, còn lại sau nút "Lọc thêm (n)"', () => {
  const filters = between(page, 'const filterControls = (', 'const filtered =');
  const main = filters.slice(0, filters.indexOf('<MoreFilters'));
  const more = between(filters, '<MoreFilters', '</MoreFilters>');

  it('Ngày chốt, Nhà máy, Mức ở ngoài (cùng ô Tìm kiếm); Category, Nhóm, Cờ ở trong khối "Lọc thêm"', () => {
    for (const k of ['p.filter.snapshotDate', 'p.filter.factory', 'p.filter.level']) expect(main, k).toContain(`label={${k}}`);
    for (const k of ['p.filter.category', 'p.filter.group', 'p.filter.flag']) {
      expect(more, k).toContain(`label={${k}}`);
      expect(main, k).not.toContain(`label={${k}}`);
    }
  });

  it('n = số bộ lọc phụ đang bật (đáp án tính tay); Mức, nhà máy, ngày chốt, "Có tồn khóa" không tính', () => {
    expect(more).toContain('countActiveFilters({ category: filters.category, materialGroup: filters.materialGroup, flag: filters.flag })');
    const secondary = (category: string, materialGroup: string, flag: string) => countActiveFilters({ category, materialGroup, flag });
    expect(secondary('', '', '')).toBe(0);
    expect(secondary('Premix', '', '')).toBe(1);
    expect(secondary('Premix', 'Vitamin', 'MISSING_SOH')).toBe(3);
    expect(posVi.page.filter.more('2')).toBe('Lọc thêm (2)');
    expect(posEn.page.filter.more('2')).toBe('More filters (2)');
  });

  it('nút có aria-expanded, aria-controls; mặc định đóng; mở bằng .collapse-grid; đóng thì ô lọc ra khỏi thứ tự Tab', () => {
    const src = read('ui/MoreFilters.tsx');
    expect(src).toContain('const [open, setOpen] = useState(false);');
    expect(src).toContain('aria-expanded={open}');
    expect(src).toContain('aria-controls={panelId}');
    expect(src).toContain('const moving = useCollapseMotion(open);');
    expect(src).toContain('collapse-grid');
    expect(src).toContain('<div id={panelId} hidden={closed}>');
  });

  it('tham số URL giữ nguyên: vẫn đọc đủ 7 tham số, Mức và "Có tồn khóa" vẫn ghi lên URL', () => {
    const fromUrl = between(page, 'function filtersFromUrl', '\n}\n');
    for (const k of ['snapshotDate', 'factoryId', 'category', 'materialGroup', 'level', 'flag', 'blocked']) expect(fromUrl, k).toContain(`params.get('${k}')`);
    expect(page).toContain("onChange={(next) => setUrlFilter('level', next.join(','))}");
    expect(page).toContain('toQueryString(query, { ...filters })');
    // đóng / mở khối không đụng URL hay bộ lọc
    expect(read('ui/MoreFilters.tsx')).not.toMatch(/useSearchParams|setParams|setFilter/);
  });

  it('dưới 640 px giữ "Bộ lọc (n)" đếm mọi bộ lọc đang bật (AC-POS-01.15)', () => {
    expect(page).toContain("activeFilterCount={countActiveFilters(filters, ['snapshotDate'])}");
  });
});

describe('AC-POS-01.79: đang tải hiện khung chờ, "—" chỉ cho lỗi hoặc thiếu quyền', () => {
  const strip = read('ui/LevelStrip.tsx');
  const table = read('ui/DataTable.tsx');

  it('thẻ mức, thẻ "Tồn bị khóa", thẻ nhịp chuẩn: khung chờ + aria-busy + chữ cho trình đọc màn hình', () => {
    expect(strip).toContain('loading ? <LoadingValue /> : t.position.dash');
    expect(strip).toContain('aria-busy={loading || undefined}');
    expect(strip).toContain('<span className="sr-only">{t.common.loading}</span>');
    expect(page).toContain('const summaryLoading = canSummary && !summary && summaryDone !== summaryRequest;');
    expect(page.match(/loading=\{summaryLoading\}/g)).toHaveLength(2);
    expect(page).toContain('totalsLoading && <StripStat');
  });

  it('hàng tổng: đang tải là khung chờ, tải xong lỗi thì "—" (cờ "đã xong" đặt ở finally)', () => {
    expect(page).toContain('const totalsLoading = !S && totalsDone !== totalsRequest;');
    expect(page).toContain('const noSum = totalsLoading ? <Skeleton className="ml-auto h-4 w-12" /> : t.position.dash;');
    expect(page).toMatch(/\.finally\(\(\) => \{\s*if \(!controller\.signal\.aborted\) setTotalsDone/);
    expect(page).toMatch(/\.finally\(\(\) => \{\s*if \(!controller\.signal\.aborted\) setSummaryDone/);
  });

  it('bảng Vị thế: chưa có dòng mà đang tải thì vẽ dòng khung chờ, bảng aria-busy; bảng khác không đổi', () => {
    expect(page).toContain('skeletonRows');
    expect(table).toContain('rows.length === 0 && loading && props.skeletonRows');
    expect(table).toContain('aria-busy={(props.skeletonRows && loading) || undefined}');
    expect(page).toContain('const [loading, setLoading] = useState(true);');
  });

  it('chờ danh sách ngày chốt và chi tiết cặp cũng là khung chờ trong vùng aria-busy', () => {
    expect(page).toMatch(/data-testid="position-loading" aria-busy="true"/);
    expect(body).toContain('<div aria-busy={loading || undefined}');
    expect(body).toContain('{loading && !detail && (');
  });

  it('Skeleton dùng lớp .skeleton (độ mờ, không gradient), ẩn với trình đọc màn hình', () => {
    const src = read('ui/Skeleton.tsx');
    expect(src).toContain('aria-hidden="true"');
    expect(src).toContain('`skeleton ${className}`');
    expect(src).not.toMatch(/gradient-|animate-/);
  });
});

describe('AC-POS-01.80: chi tiết cặp là danh sách khối gập/mở', () => {
  it('mở sẵn: tồn kho, dự phóng, PO; đóng sẵn: nhu cầu, lệnh khóa (đáp án tính tay)', () => {
    expect(JUMP_KEYS.map((k) => [k, blockOpenByDefault(k, false)])).toEqual([
      ['stock', true],
      ['demand', false],
      ['projection', true],
      ['orders', true],
      ['blocks', false],
    ]);
  });

  it('có dự báo mới hơn số sửa tay thì "Nhu cầu tháng" mở sẵn; khối khác không đổi', () => {
    expect(JUMP_KEYS.filter((k) => blockOpenByDefault(k, true))).toEqual(['stock', 'demand', 'projection', 'orders']);
  });

  it('tiêu đề h3 chứa nút aria-expanded; chuyển động dùng .collapse-grid + useCollapseMotion; đóng hẳn thì hidden, không tháo', () => {
    expect(block).toMatch(/<h3[^>]*>\s*<button\s+type="button"\s+aria-expanded=\{open\}\s+aria-controls=\{bodyId\}/);
    expect(block).toContain('const moving = useCollapseMotion(open);');
    expect(block).toContain('<div className="collapse-grid" data-collapsed={!open || undefined} data-moving={moving || undefined}>');
    expect(block).toContain('<div id={bodyId} className="min-w-0" hidden={!open && !moving}>'); // bảng rộng tự cuộn, khung không cuộn ngang
    expect(block).not.toMatch(/\{open && /);
  });

  it('mỗi khối nối đúng trạng thái; đổi cặp thì về mặc định', () => {
    for (const k of JUMP_KEYS) expect(body, k).toContain(`{...fold('${k}')}`);
    expect(body).toContain('setBlockChoice({});');
  });

  it('thanh nhảy mục mở khối đích đang đóng rồi cuộn lại khi trượt xong', () => {
    const jump = between(body, 'const jumpTo = ', 'const forecastNote');
    expect(jump).toContain('opened = !isOpen(key);');
    expect(jump).toContain('setBlock(key, true);');
    expect(jump).toContain("if (opened) window.setTimeout(() => target.scrollIntoView({ block: 'start', behavior: 'auto' }), 260);");
  });

  it('tổng trên tiêu đề là số server (PO, đi đường, đang khóa, nhu cầu); phiếu nhận không có tổng; không tự cộng (G3)', () => {
    expect(body).toContain('summary={`${kg(p.poPendingKg)} kg`}');
    expect(body).toContain('summary={d.blocks.lockedSummary(kg(p.blockedKg))}');
    expect(posVi.detail.blocks.lockedSummary('500')).toBe('Đang khóa 500 kg');
    expect(posEn.detail.blocks.lockedSummary('500')).toBe('500 kg blocked');
    expect(body).not.toMatch(/\.reduce\(/);
  });

  it('nút "Khóa hàng", lịch giao và "Chuyển hàng" còn nguyên; "Khóa hàng", lịch giao đứng ở tiêu đề khối nên đóng khối vẫn bấm được', () => {
    const blocks = between(body, '<JumpTarget id="blocks">', '</JumpTarget>');
    expect(between(blocks, 'actions={', '>\n                  <div')).toContain("setBlockDialog({ kind: 'create' })");
    expect(between(body, '<JumpTarget id="orders">', 'detail.lines.purchaseOrders.length === 0 ? (')).toContain('d.po.addScheduleGeneral');
    expect(body).toContain('<ManualTransferButton label={manualLabel}');
    expect(block.indexOf('{actions && <div')).toBeLessThan(block.indexOf('collapse-grid" data-collapsed'));
  });
});

describe('AC-POS-01.81: tiêu đề cột trung tính', () => {
  const table = read('ui/DataTable.tsx');

  it('chỉ bảng Vị thế bật neutralHead; nền surface-muted, chữ fg-muted, nét vừa', () => {
    expect(page).toContain('neutralHead');
    expect(table).toContain("const headBg = props.neutralHead ? 'bg-surface-muted' : 'bg-primary-tint';");
    expect(table).toContain("props.neutralHead ? 'font-medium' : 'font-semibold'");
    expect(table).toContain("props.neutralHead ? 'text-fg-muted");
  });

  it('bảng trong chi tiết cặp cùng kiểu đầu bảng, chỉ token', () => {
    expect(body).toContain("const HEAD = 'bg-surface-muted text-fg-muted';");
    const projection = read('position/ProjectionSection.tsx');
    expect(projection).toContain('bg-surface-muted text-fg-muted');
    expect(projection).not.toContain('bg-primary-tint');
  });
});
