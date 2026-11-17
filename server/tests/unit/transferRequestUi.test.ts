// Giao diện Đề nghị điều chuyển (TASK TR-UI; US-SUP-13, AC-SUP-13.1 → .11, M14 mục 3-4, UF-17).
// Client không có bộ chạy component riêng, nên theo thông lệ của dự án: logic thuần import thẳng từ client/src, phần React kiểm bằng quét mã nguồn
// (quyền, hợp đồng với API, thứ tự hộp xác nhận, i18n). Đo chiều cao khung và cuộn ngang chạy bằng trình duyệt (ghi ở mô tả PR).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { jumpKeysFor, JUMP_KEYS } from '../../../client/src/position/detailLogic.js';
import { en, vi } from '../../../client/src/i18n/messages/transferRequests.js';
import {
  canChangeTransferRequestStatus,
  canCreateTransferRequest,
  canExportTransferRequests,
  canViewTransferRequests,
  pairRequestsPath,
  pairSentQuery,
  parseNeedByDate,
  parseRequestedKg,
  requestDirection,
  requestFiltersFromUrl,
  requestListFilters,
  tabFromUrl,
} from '../../../client/src/transfers/transferRequestLogic.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');

const ALL = ['transfer-request.view', 'transfer-request.create', 'transfer-request.status', 'transfer-request.export'];
const planner = { permissions: ALL, factoryScope: 'ALL' };
const plannerAssigned = { permissions: ALL, factoryScope: 'ASSIGNED' };
const factory = { permissions: ['transfer-request.view'], factoryScope: 'ASSIGNED' };
const viewer = { permissions: ['transfer-request.view'], factoryScope: 'ALL' };
const nobody = { permissions: ['transfer.view'], factoryScope: 'ALL' };

describe('AC-SUP-13.10: nút và mục chỉ hiện với quyền VÀ phạm vi ALL; thiếu quyền xem thì không gọi API', () => {
  it('PLANNER ALL: đủ nút; ADMIN-like cũng đủ khi có mã quyền', () => {
    expect(canViewTransferRequests(planner)).toBe(true);
    expect(canCreateTransferRequest(planner)).toBe(true);
    expect(canChangeTransferRequestStatus(planner)).toBe(true);
    expect(canExportTransferRequests(planner)).toBe(true);
  });

  it('FACTORY và VIEWER: chỉ xem; không nguồn điều chuyển, không nút tạo, đổi trạng thái, xuất', () => {
    for (const u of [factory, viewer]) {
      expect(canViewTransferRequests(u)).toBe(true);
      expect(canCreateTransferRequest(u)).toBe(false);
      expect(canChangeTransferRequestStatus(u)).toBe(false);
      expect(canExportTransferRequests(u)).toBe(false);
    }
  });

  it('có mã quyền nhưng phạm vi ASSIGNED: vẫn ẩn nút ghi (BR-66), xem thì còn', () => {
    expect(canViewTransferRequests(plannerAssigned)).toBe(true);
    expect(canCreateTransferRequest(plannerAssigned)).toBe(false);
    expect(canChangeTransferRequestStatus(plannerAssigned)).toBe(false);
    expect(canExportTransferRequests(plannerAssigned)).toBe(false);
  });

  it('không có transfer-request.view: không tab, URL ?tab=requests về tab TO; chưa đăng nhập: không quyền nào', () => {
    expect(canViewTransferRequests(nobody)).toBe(false);
    expect(canViewTransferRequests(null)).toBe(false);
    expect(canCreateTransferRequest(null)).toBe(false);
    expect(tabFromUrl(new URLSearchParams('tab=requests'), false)).toBe('orders');
  });

  it('mã nguồn: hook chỉ gọi API khi có quyền (nhánh off không gọi), trang Điều chuyển chỉ dựng tab khi có quyền xem', () => {
    const hook = read('position/PairTransferSections.tsx');
    expect(hook).toContain("if (!canSources) return setSources({ state: 'off' });");
    expect(hook).toContain("if (!canRequests) return setRequests({ state: 'off' });");
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('canSources: canSources && p !== undefined');
    expect(body).toContain('const canSources = canCreateTransferRequest(user);');
    expect(body).toContain('const canRequests = canViewTransferRequests(user);');
    const page = read('transfers/TransferListPage.tsx');
    expect(page).toContain('const canRequests = canViewTransferRequests(user);');
    expect(page).toContain('{canRequests && (');
    // Tab đề nghị (và các lệnh gọi API của nó) chỉ được dựng trong nhánh tab === 'requests', mà tab đó chỉ có khi có quyền xem.
    expect(page).toContain("tab === 'requests' ? (");
  });

  it('mã nguồn: danh sách dùng quyền + phạm vi cho nút đổi trạng thái và xuất Excel', () => {
    const src = read('transfers/TransferRequestsTab.tsx');
    expect(src).toContain('canChangeTransferRequestStatus(user)');
    expect(src).toContain('canExportTransferRequests(user)');
    expect(src).toContain('{canExport && (');
    expect(src).toContain("canStatus && r.requestStatus === 'SENT'");
  });
});

describe('AC-SUP-13.3: hộp tạo: kg nguyên > 0, ngày cần mặc định của server, hộp xác nhận trước khi gọi API', () => {
  it('số kg: nguyên dương; 0, âm, thập phân, chữ, rỗng → null', () => {
    expect(parseRequestedKg('600')).toBe(600);
    expect(parseRequestedKg(' 1000 ')).toBe(1000);
    for (const bad of ['0', '-5', '12.5', '1,000', 'abc', '', '007']) expect(parseRequestedKg(bad), bad).toBeNull();
  });

  it('ngày cần: rỗng = để server dùng mặc định; đúng dạng giữ nguyên; sai dạng → undefined', () => {
    expect(parseNeedByDate('')).toBeNull();
    expect(parseNeedByDate('2026-11-19')).toBe('2026-11-19');
    expect(parseNeedByDate('19/11/2026')).toBeUndefined();
  });

  it('mã nguồn: số kg và ngày mặc định lấy từ dòng đề xuất của server; nhà máy cho, nhận, nguyên liệu chỉ đọc', () => {
    const src = read('transfers/TransferRequestDialogs.tsx');
    expect(src).toContain('useState(String(source.suggestedKg))');
    expect(src).toContain('useState(source.needByDate)');
    expect(src).toContain('fromFactoryId: source.fromFactoryId, toFactoryId: source.toFactoryId, materialId: source.materialId');
    const form = src.slice(src.indexOf('<Dialog title={c.title}'), src.indexOf('const TARGETS'));
    expect(form.match(/<Input /g)).toHaveLength(2); // chỉ số kg và ngày cần là ô nhập
  });

  it('mã nguồn: API tạo chỉ gọi ở nút "Xác nhận tạo" của hộp tóm tắt, không gọi ở bước nhập', () => {
    const src = read('transfers/TransferRequestDialogs.tsx');
    expect(src.match(/createTransferRequest\(/g)).toHaveLength(1);
    const confirmFn = src.slice(src.indexOf('async function confirm()'), src.indexOf('const errorBox'));
    expect(confirmFn).toContain('createTransferRequest(');
    const next = src.slice(src.indexOf('function next('), src.indexOf('async function confirm()'));
    expect(next).toContain("setStep('confirm')");
    expect(next).not.toContain('createTransferRequest');
    expect(src).toContain("step === 'confirm'");
    expect(src).toContain('onClick={confirm}');
  });

  it('mã nguồn: tạo xong báo mã đề nghị và tải lại chi tiết cặp', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('setCreatedCode(r.requestCode)');
    expect(body).toMatch(/onCreated=\{\(r\) => \{[\s\S]*?changed\(\);/);
    expect(body).toContain('t.transferRequests.create.created(createdCode)');
  });
});

describe('AC-SUP-13.4: lỗi 400 của server hiện nguyên văn, không chặn số kg ở client', () => {
  it('mã nguồn: lỗi qua heldError (nguyên văn server, kèm details), quay lại bước nhập để sửa; không so với dư ở client', () => {
    const src = read('transfers/TransferRequestDialogs.tsx');
    expect(src).toContain('heldError(err');
    expect(src).toContain("setStep('form'); // lỗi 400");
    expect(src).not.toMatch(/surplusKg\s*[<>-]/);
    expect(src).not.toMatch(/Math\./);
  });

  it('heldError giữ nguyên thông báo server (số kg tối đa)', async () => {
    const { heldError } = await import('../../../client/src/purchase-requests/heldMessage.js');
    const { ApiError } = await import('../../../client/src/api/client.js');
    const h = heldError(new ApiError(400, 'VALIDATION_ERROR', 'Dữ liệu không hợp lệ', [{ field: 'requestedQtyKg', message: 'Vượt lượng dư: tối đa 3500 kg' }]), () => 'x');
    expect(h?.msg({} as never)).toBe('Dữ liệu không hợp lệ: Vượt lượng dư: tối đa 3500 kg');
  });
});

describe('AC-SUP-13.1, AC-SUP-13.2: mục "Nguồn điều chuyển" hiện số của server, không tự tính (G3)', () => {
  it('mã nguồn: liệt kê nhà máy cho, kg dư, kg đề xuất và nút theo từng dòng; không có phép tính trên số kg', () => {
    const src = read('position/PairTransferSections.tsx');
    expect(src).toContain('s.fromFactoryCode');
    expect(src).toContain('p.sourceLine(fmt.int(s.surplusKg), fmt.int(s.suggestedKg))');
    expect(src).toContain('{p.createButton}');
    expect(src).not.toMatch(/Math\./);
    expect(src).not.toMatch(/surplusKg\s*[-+*/]|suggestedKg\s*[-+*/]|shortageKg\s*[-+*/]/);
  });

  it('mã nguồn: không có đề xuất thì không vẽ thẻ, chỉ một dòng chữ gom chung với TO và Phiếu nhận rỗng (AC-POS-01.27)', () => {
    const body = read('position/PositionDetailBody.tsx');
    expect(body).toContain('{sourceList.length > 0 && sourcesOpen && (');
    expect(body).toContain('[d.transit.title(0), d.receipts.title(0), ...transferEmptyParts].join');
    expect(body).toContain('sources.state === \'ready\' && sourceList.length === 0 ? [t.transferRequests.pair.sourcesEmpty]');
  });
});

describe('AC-SUP-13.9: mục "đang gửi" của cặp, tab danh sách trên URL, bảng đủ phân trang, sắp xếp, lọc, tìm', () => {
  it('tham số API của mục "đang gửi": SENT, nhà máy (cho hoặc nhận) + nguyên liệu, không phân trang', () => {
    const q = new URLSearchParams(pairSentQuery(7, 42));
    expect(q.get('factoryId')).toBe('7');
    expect(q.get('materialId')).toBe('42');
    expect(q.get('status')).toBe('SENT');
    expect(q.get('pageSize')).toBe('all');
    expect(q.has('fromFactoryId') || q.has('toFactoryId')).toBe(false);
  });

  it('liên kết sang tab danh sách đã lọc, và đọc lại đúng từ URL (sai định dạng thì bỏ)', () => {
    const link = pairRequestsPath(7, 42);
    expect(link.startsWith('/transfers?')).toBe(true);
    const params = new URLSearchParams(link.split('?')[1]);
    expect(tabFromUrl(params, true)).toBe('requests');
    expect(requestFiltersFromUrl(params)).toEqual({ status: 'SENT', factoryId: '7', materialId: '42' });
    expect(requestFiltersFromUrl(new URLSearchParams('status=HACK&factoryId=7'))).toEqual({ status: '', factoryId: '', materialId: '' }); // thiếu nửa cặp thì bỏ cả cặp
    expect(requestFiltersFromUrl(new URLSearchParams('factoryId=abc&materialId=1'))).toEqual({ status: '', factoryId: '', materialId: '' });
    expect(tabFromUrl(new URLSearchParams(''), true)).toBe('orders');
  });

  it('dựng tham số lọc gửi API: trạng thái, nhà máy cho, nhà máy nhận, cặp; giá trị rỗng không gửi', () => {
    const f = requestListFilters({ status: 'SENT', fromFactoryId: '2', toFactoryId: '', pair: { factoryId: '', materialId: '' } });
    expect(f).toEqual({ status: 'SENT', fromFactoryId: '2', toFactoryId: '', factoryId: '', materialId: '' });
  });

  it('chiều của đề nghị so với nhà máy của cặp: đi khi là bên cho, đến khi là bên nhận', () => {
    expect(requestDirection({ fromFactoryId: 7 }, 7)).toBe('out');
    expect(requestDirection({ fromFactoryId: 3 }, 7)).toBe('in');
  });

  it('mã nguồn: thanh nhảy mục thêm "transfer" chỉ khi có dữ liệu; vẫn 5 mục như cũ khi không', () => {
    expect([...jumpKeysFor(false)]).toEqual([...JUMP_KEYS]);
    expect([...jumpKeysFor(true)]).toEqual(['stock', 'demand', 'projection', 'orders', 'transfer', 'blocks']);
    expect(read('position/PositionDetailBody.tsx')).toContain('<JumpTarget id="transfer">');
  });

  it('mã nguồn: màn Điều chuyển có tab trên URL (?tab=), bảng đủ phân trang, sắp xếp, lọc, tìm, chọn cột và chọn dòng để xuất', () => {
    const page = read('transfers/TransferListPage.tsx');
    expect(page).toContain("setParams(key === 'orders' ? {} : { tab: key }, { replace: true })");
    expect(page).toContain('tabs.requests');
    const tab = read('transfers/TransferRequestsTab.tsx');
    expect(tab).toContain('<DataTable');
    expect(tab).toContain('columnsId="transferRequests"');
    expect(tab).toContain('searchPlaceholder');
    for (const key of ['requestCode', 'fromFactoryCode', 'toFactoryCode', 'materialCode', 'requestedQtyKg', 'needByDate']) expect(tab, key).toContain(`'${key}'`);
    for (const f of ['filterStatus', 'filterFrom', 'filterTo']) expect(tab, f).toContain(f);
    expect(tab).toContain('TRANSFER_REQUEST_STATUSES.map');
    const table = read('ui/DataTable.tsx');
    expect(table).toContain("['all', '50', '20', '10']"); // PAGE_SIZES dùng chung
  });
});

describe('AC-SUP-13.7, AC-SUP-13.8: TO gợi ý khớp chỉ là gợi ý; xác nhận mới đổi MATCHED kèm số TO', () => {
  it('mã nguồn: ứng viên chỉ tải để xem; nút "Xác nhận khớp" gọi đổi trạng thái MATCHED với số TO của ứng viên; có liên kết sang chi tiết TO', () => {
    const src = read('transfers/TransferRequestsTab.tsx');
    expect(src).toContain('listMatchCandidates(request.transferRequestId');
    expect(src).toContain("changeTransferRequestStatus(request.transferRequestId, 'MATCHED', c.transferNumber)");
    expect(src).toContain('{canConfirm && (');
    expect(src).toContain('to={`/transfers/${encodeURIComponent(c.transferNumber)}`}');
    expect(src).toContain("r.requestStatus === 'SENT' && <Candidates");
  });

  it('mã nguồn: hộp đổi trạng thái chặn MATCHED không số TO ở client; lỗi 400/409 của server hiện nguyên văn; hủy phải xác nhận', () => {
    const src = read('transfers/TransferRequestDialogs.tsx');
    expect(src).toContain("status === 'MATCHED' && transferNumber.trim() === ''");
    expect(src).toContain('d.cancelWarning(request.requestCode)');
    expect(src).toContain('heldError(err, (m) => m.transferRequests.dialog.error)');
    expect(src).toContain('changeTransferRequestStatus(request.transferRequestId');
  });

  it('mã nguồn: API gửi số TO chỉ khi có (PUT /transfer-requests/:id/status)', () => {
    const api = read('transfers/transferRequestApi.ts');
    expect(api).toContain("'PUT', `/transfer-requests/${transferRequestId}/status`");
    expect(api).toContain('...(transferNumber ? { transferNumber } : {})');
  });
});

describe('AC-SUP-13.6: xuất Excel các dòng đã chọn', () => {
  it('mã nguồn: POST /transfer-requests/export với danh sách mã; nút xuất tắt khi chưa chọn dòng', () => {
    expect(read('transfers/transferRequestApi.ts')).toContain("apiDownload('/transfer-requests/export', { ids }");
    const tab = read('transfers/TransferRequestsTab.tsx');
    expect(tab).toContain('disabled={picked.size === 0 || exporting}');
    expect(tab).toContain('exportTransferRequests([...picked.keys()])');
  });
});

describe('AC-SUP-13.5: tab Gợi ý của Đề nghị mua cho biết vì sao gợi ý giảm, không tính lại', () => {
  it('mã nguồn: panel chi tiết hiện transferInboundKg do API trả (chỉ khi > 0); kiểu dữ liệu có trường này', () => {
    expect(read('purchase-requests/purchaseRequestApi.ts')).toContain('transferInboundKg: number;');
    const panel = read('purchase-requests/DetailPanels.tsx');
    expect(panel).toContain('row.transferInboundKg > 0');
    expect(panel).toContain('kg(row.transferInboundKg)');
    expect(panel).not.toMatch(/baseKg\s*-\s*row\.transferInboundKg/);
  });
});

describe('AC-SUP-13.11: ô "Số ngày vận chuyển điều chuyển" ở Cấu hình chung', () => {
  it('mã nguồn: có trong kiểu cấu hình, nhóm ô và chữ; đi cùng các ô khác khi lưu', () => {
    expect(read('catalog/catalogWriteApi.ts')).toContain('transferLeadDays: number;');
    const cfg = read('catalog/ConfigTab.tsx');
    expect(cfg).toContain("{ id: 'transferRequest', fields: ['transferLeadDays'] }");
    expect(cfg).toContain('t.transferRequests.config.leadDays');
    expect(cfg).toContain('disabled={!canEdit}'); // chỉ người có system-config.edit sửa được
  });

  it('chữ khoảng 0–30 ở cả hai ngôn ngữ', () => {
    expect(vi.config.leadDays).toContain('0–30');
    expect(en.config.leadDays).toContain('0–30');
  });
});

describe('AC-SUP-13.9, AC-ALL-04: chuỗi VI và EN đủ, không để trống, EN khác VI', () => {
  const flat = (o: unknown, prefix = ''): [string, unknown][] =>
    Object.entries(o as Record<string, unknown>).flatMap(([k, v]) => (v !== null && typeof v === 'object' ? flat(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v] as [string, unknown]]));

  it('hai ngôn ngữ cùng bộ khóa; chuỗi không rỗng; hàm sinh chuỗi có kết quả', () => {
    const viKeys = flat(vi).map(([k]) => k);
    expect(flat(en).map(([k]) => k)).toEqual(viKeys);
    for (const [k, v] of [...flat(vi), ...flat(en)]) {
      if (typeof v === 'string') expect(v.trim(), k).not.toBe('');
      else expect(typeof v, k).toBe('function');
    }
  });

  it('chữ EN không còn là chữ VI (dấu tiếng Việt) và chữ VI có dấu', () => {
    const accent = /[ăâđêôơưáàảãạéèẻẽẹíìỉĩịóòỏõọúùủũụýỳỷỹỵ]/i;
    for (const [k, v] of flat(en)) if (typeof v === 'string') expect(accent.test(v), `en ${k}: ${v}`).toBe(false);
    expect(accent.test(vi.pair.sourcesEmpty)).toBe(true);
  });

  it('hàm tóm tắt hộp xác nhận nêu đủ nhà máy cho, nhận, nguyên liệu, kg, ngày (hai ngôn ngữ)', () => {
    for (const m of [vi, en]) {
      const text = m.create.summary('TB', 'BD', 'MAT1 — Vitamin', '600', '2026-11-19');
      for (const part of ['TB', 'BD', 'MAT1 — Vitamin', '600', '2026-11-19']) expect(text).toContain(part);
    }
  });

  it('trạng thái đủ bốn mã ở hai ngôn ngữ', () => {
    for (const m of [vi, en]) expect(Object.keys(m.status).sort()).toEqual(['CANCELLED', 'EXPIRED', 'MATCHED', 'SENT']);
  });
});

describe('AC-SUP-13.9: hai mục điều chuyển ở chi tiết cặp đóng mặc định sau nút đếm số (chủ dự án chốt 17/11/2026, giữ AC-POS-01.29, .33)', () => {
  const body = read('position/PositionDetailBody.tsx');
  const sections = read('position/PairTransferSections.tsx');

  it('mặc định đóng cả hai; danh sách chỉ vẽ khi mở', () => {
    expect(body).toContain('const [sourcesOpen, setSourcesOpen] = useState(false);');
    expect(body).toContain('const [requestsOpen, setRequestsOpen] = useState(false);');
    expect(body).toContain('{sourceList.length > 0 && sourcesOpen && (');
    expect(body).toContain('{requestList.length > 0 && requestsOpen && (');
  });

  it('nút "tên (n)" có aria-expanded và aria-controls; n = 0 hoặc lỗi tải thì chỉ là chữ, không phải nút', () => {
    expect(sections).toContain('aria-expanded={open}');
    expect(sections).toContain('aria-controls={id}');
    expect(sections).toContain('sourcesN > 0 ? toggle(');
    expect(sections).toContain('requestsN > 0 ? toggle(');
    expect(sections).toContain('<span className="px-1.5 text-sm text-fg-muted">{sourcesNote}</span>');
    // Hai nút nằm chung một hàng, tự xuống dòng khi hết chỗ.
    expect(sections).toContain('flex flex-wrap items-center');
    expect(vi.pair.requestsToggle('2')).toBe('Đề nghị điều chuyển (2)');
    expect(en.pair.requestsToggle('2')).toBe('Transfer requests (2)');
    expect(vi.pair.sourcesTitle('3')).toBe('Nguồn điều chuyển (3)');
  });

  it('nút là <button> thật (Button), dùng được bằng bàn phím; thanh nhảy mục vẫn có đích "transfer"', () => {
    expect(sections).toMatch(/<Button variant="ghost" size="sm"[^>]*aria-expanded=\{open\}/);
    expect(body).toContain('<JumpTarget id="transfer">');
    expect(sections).toContain("'data-jump-title': ''"); // tiêu điểm vào nút đầu của dòng khi nhảy tới
  });

  it('tạo đề nghị xong: mục "đang gửi" tự mở, thông báo mã giữ nguyên; đổi cặp thì đóng lại', () => {
    expect(body).toMatch(/setCreatedCode\(r\.requestCode\);\s*\n\s*setRequestsOpen\(true\);/);
    expect(body).toContain('t.transferRequests.create.created(createdCode)');
    expect(body).toMatch(/setCreateSource\(null\);\s*\n\s*setCreatedCode\(null\);\s*\n\s*setSourcesOpen\(false\);\s*\n\s*setRequestsOpen\(false\);/);
  });

  it('tải lại sau khi tạo giữ danh sách cũ của đúng cặp đó (không nhấp nháy), không giữ khi sang cặp khác', () => {
    expect(sections).toContain("s.state === 'ready' && s.key === pairKey ? s");
  });

  it('khi có mục điều chuyển, chữ "rỗng" không lặp ở dòng chung với TO và Phiếu nhận', () => {
    expect(body).toContain('const transferEmptyParts = hasTransferSection ? [] : [');
  });
});

describe('AC-SUP-13.8: hộp đổi trạng thái không giữ lỗi của lựa chọn cũ (sửa sau kiểm production 17/11/2026)', () => {
  const src = read('transfers/TransferRequestDialogs.tsx');
  const dialog = src.slice(src.indexOf('export function ChangeTransferStatusDialog'));

  it('đổi lựa chọn trạng thái thì xóa lỗi đang hiện (vd "cần nhập số TO" sau khi chọn "Đã hủy")', () => {
    expect(dialog).toMatch(/onChange=\{\(\) => \{\s*setStatus\(a\);\s*setError\(null\);/);
  });

  it('gõ số TO thì xóa lỗi "cần nhập số TO"', () => {
    expect(dialog).toMatch(/setTransferNumber\(e\.target\.value\);\s*setError\(null\);/);
  });

  it('vẫn chặn MATCHED khi chưa có số TO trước khi gọi API', () => {
    expect(dialog).toContain("if (status === 'MATCHED' && transferNumber.trim() === '') return setError(held((m) => m.transferRequests.dialog.toRequired));");
  });
});
