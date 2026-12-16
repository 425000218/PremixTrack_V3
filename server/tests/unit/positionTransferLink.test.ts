// Liên kết từ chi tiết cặp sang danh sách TO đã lọc (US-POS-01 AC-POS-01.36, AC-POS-01.37).
// Cùng thông lệ với positionDetailLayout.test.ts: hàm thuần import thẳng từ client/src (đáp án tính tay); phần React kiểm bằng quét mã nguồn.
// Số đo trình duyệt (chiều cao khung trước/sau, không cuộn ngang, vùng chạm, đọc `search` từ URL) ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { canShowTransferLink } from '../../../client/src/position/detailLogic.js';
import { searchFromUrl, transfersSearchPath } from '../../../client/src/position/pairLinks.js';
import { en as posEn, vi as posVi } from '../../../client/src/i18n/messages/position.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const q = (query: string) => new URLSearchParams(query);

describe('AC-POS-01.36: liên kết "Xem tất cả TO của nguyên liệu này"', () => {
  it('chỉ người có transfer.view thấy; thiếu quyền hoặc chưa đăng nhập thì ẩn (server vẫn kiểm, G5)', () => {
    expect(canShowTransferLink({ permissions: ['transfer.view', 'position.view'] })).toBe(true);
    expect(canShowTransferLink({ permissions: ['position.view', 'transfer-request.view'] })).toBe(false);
    expect(canShowTransferLink({ permissions: [] })).toBe(false);
    expect(canShowTransferLink(null)).toBe(false);
  });

  it('đích là /transfers?search=<mã nguyên liệu>, mã được mã hóa an toàn', () => {
    expect(transfersSearchPath('2300138')).toBe('/transfers?search=2300138');
    expect(transfersSearchPath('A B&c=1')).toBe('/transfers?search=A+B%26c%3D1');
  });

  it('AC-POS-01.36: khung trượt luôn nhãn ngắn ở mọi bề rộng, trang đầy đủ giữ nhãn dài từ 640 px (nhãn đầy đủ luôn là aria-label)', () => {
    const src = read('position/PositionDetailBody.tsx');
    const link = src.slice(src.indexOf('{showTransferLink && ('), src.indexOf('detail.lines.purchaseOrders.length === 0 ? ('));
    // nhánh khung trượt: chỉ nhãn ngắn, không có lớp ẩn/hiện theo breakpoint
    const drawerBranch = link.slice(link.indexOf('{drawer ? ('), link.indexOf(') : ('));
    expect(drawerBranch).toContain('d.po.allTransfersShort');
    expect(drawerBranch).not.toContain('d.po.allTransfers}');
    expect(drawerBranch).not.toContain('sm:hidden');
    // nhánh trang đầy đủ: như cũ
    const pageBranch = link.slice(link.indexOf(') : ('));
    expect(pageBranch).toContain('<span className="sm:hidden">{d.po.allTransfersShort}</span>');
    expect(pageBranch).toContain('<span className="max-sm:hidden">{d.po.allTransfers}</span>');
    expect(link).toContain('aria-label={d.po.allTransfers}');
  });

  it('nhãn VI và EN; dưới 640 px nhãn ngắn, tên đầy đủ là aria-label', () => {
    expect(posVi.detail.po.allTransfers).toBe('Xem tất cả TO của nguyên liệu này');
    expect(posEn.detail.po.allTransfers).toBe('View all TOs of this material');
    expect(posVi.detail.po.allTransfersShort).toBe('Xem tất cả TO');
    expect(posEn.detail.po.allTransfersShort).toBe('View all TOs');
  });

  it('mã nguồn: ở cả khung trượt và trang đầy đủ, không phụ thuộc có TO đang đi đường; chung dòng với nút lịch giao (không thêm hàng)', () => {
    const src = read('position/PositionDetailBody.tsx');
    expect(src).toContain('const showTransferLink = canShowTransferLink(user);');
    expect(src).toContain('(showPlanButtons || showTransferLink || (pairSuggestion && purchaseButton)) && ('); // thêm nút Tạo đề nghị mua cùng dòng (AC-POS-01.92, 02/12/2026)
    expect(src).toContain('to={transfersFromPairPath(p.materialCode, p, detail.snapshotDate)} aria-label={d.po.allTransfers}'); // AC-POS-01.109: mang ngữ cảnh cặp
    // liên kết nằm trong thẻ PO (luôn vẽ), không nằm trong nhánh `!transitEmpty` hay `drawer`
    const link = src.indexOf('{showTransferLink && (');
    expect(link).toBeGreaterThan(src.indexOf('title={d.po.title('));
    expect(link).toBeLessThan(src.indexOf('detail.lines.purchaseOrders.length === 0 ? ('));
  });
});

describe('AC-POS-01.37: màn Điều chuyển đọc ?search= (đáp án tính tay)', () => {
  it('có search thì lấy chuỗi đó; không có thì rỗng (hành vi như cũ)', () => {
    expect(searchFromUrl(q('search=2300138'))).toBe('2300138');
    expect(searchFromUrl(q(''))).toBe('');
    expect(searchFromUrl(q('tab=requests'))).toBe('');
    expect(searchFromUrl(q('search='))).toBe('');
  });

  it('cắt khoảng trắng đầu cuối, bỏ ký tự điều khiển, tối đa 100 ký tự (khớp @Search NVARCHAR(100))', () => {
    expect(searchFromUrl(q('search=%20%202300138%20'))).toBe('2300138');
    expect(searchFromUrl(q('search=A%0AB'))).toBe('A B');
    expect(searchFromUrl(q('search=' + 'x'.repeat(150)))).toHaveLength(100);
  });

  it('mã nguồn: điền sẵn ô tìm của tab Danh sách TO, về trang 1; tab Đề nghị không đọc search; đổi chuỗi trên URL thì dựng lại tab', () => {
    const src = read('transfers/TransferListPage.tsx');
    expect(src).toContain("useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'transferNumber', order: 'desc', search: initialSearch });");
    expect(read('ui/DataTable.tsx')).toContain("DEFAULT_TABLE_QUERY: TableQuery = { page: 1,"); // khởi tạo ở trang 1
    expect(src).toContain('const urlSearch = searchFromUrl(params);');
    expect(src).toContain('<TransferOrdersTab key={urlSearch} initialSearch={urlSearch} />');
    expect(src).toContain('<TransferRequestsTab />'); // tab Đề nghị không nhận initialSearch
    expect(src).toContain("setParams({ ...(key === 'orders' ? {} : { tab: key }), ...originParamsOf(params) }, { replace: true });"); // đổi tab gỡ search, giữ ngữ cảnh quay về (AC-POS-01.111)
  });

  it('chuỗi chỉ đi vào tham số search của GET /transfers đã có (không thêm API, SP, quyền)', () => {
    const api = read('transfers/transferApi.ts');
    expect(api).toContain('/transfers?');
  });
});

