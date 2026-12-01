// Giao diện Chuyển hàng (F09, US-SUP-15; BR-71 → BR-73). Theo thông lệ của dự án: logic thuần import thẳng từ client/src, phần React kiểm bằng quét mã nguồn.
// Đo chiều cao khung, bề rộng màn hình và các tình huống chạy trên trình duyệt với API giả, ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ApiError } from '../../../client/src/api/client.js';
import { en, vi } from '../../../client/src/i18n/messages/transferRequests.js';
import type { ManualTransferFactory, ManualTransferOptions } from '../../../client/src/transfers/transferRequestApi.js';
import { canCreateTransferRequest, classifyManualFailure, manualBlock, manualRoute, manualTrackingHint, pairCreatedPath, TRACKED_PAIRS_PATH } from '../../../client/src/transfers/transferRequestLogic.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const noComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '').replace(/\s\/\/ .*$/gm, '');
const dialog = noComments(read('transfers/ManualTransferDialog.tsx'));
const body = read('position/PositionDetailBody.tsx');
const sections = read('position/PairTransferSections.tsx');

const factory = (factoryId: number, factoryCode: string, capKg: number): ManualTransferFactory => ({
  factoryId,
  factoryCode,
  factoryName: `Nhà máy ${factoryCode}`,
  level: 'BALANCED',
  hasStock: true,
  availableKg: 5000,
  sentOutKg: 300,
  plannedOutKg: 200,
  capKg,
  surplusKg: 3000,
  warningReserveKg: 1500,
  noStock: false,
});
const options = (over: Partial<ManualTransferOptions> = {}): ManualTransferOptions => ({
  snapshotDate: '2026-11-20',
  factoryId: 1,
  materialId: 9,
  needByDate: '2026-11-23',
  viewed: factory(1, 'D', 4500),
  partners: [factory(2, 'R', 500), factory(3, 'X', 0)],
  ...over,
});
const warningDetails = [
  { field: 'confirmBelowWarning', message: 'Nhà máy cho còn 1499 kg' },
  { field: 'requestedQtyKg', message: '3001' },
  { field: 'remainingKg', message: '1499' },
  { field: 'warningReserveKg', message: '1500' },
  { field: 'capKg', message: '4500' },
];

describe('Chọn chiều và nhà máy (AC-SUP-15.1, .2, .4, .11)', () => {
  it('AC-SUP-15.1: Chuyển đi: nhà máy đang xem là bên cho, dùng trần của nhà máy đang xem', () => {
    const route = manualRoute(options(), 'OUT', '2');
    expect([route?.donor.factoryCode, route?.receiver.factoryCode, route?.donor.capKg]).toEqual(['D', 'R', 4500]);
  });

  it('AC-SUP-15.2: Nhận về: nhà máy còn lại là bên cho, dùng trần của nhà máy đó', () => {
    const route = manualRoute(options(), 'IN', '2');
    expect([route?.donor.factoryCode, route?.receiver.factoryCode, route?.donor.capKg]).toEqual(['R', 'D', 500]);
  });

  it('AC-SUP-15.4: chưa chọn hoặc nhà máy không có trong danh sách server trả → không có tuyến; danh sách rỗng → khóa', () => {
    expect(manualRoute(options(), 'OUT', '')).toBeNull();
    expect(manualRoute(options(), 'OUT', '99')).toBeNull();
    expect(manualBlock(options({ partners: [] }), 'OUT')).toEqual({ kind: 'NO_PARTNER' });
  });

  it('AC-SUP-15.11: trần 0 do server trả → khóa, nêu đúng nhà máy cho; chiều Nhận về chỉ khóa khi mọi nhà máy đều 0', () => {
    expect(manualBlock(options({ viewed: factory(1, 'D', 0) }), 'OUT')).toEqual({ kind: 'ZERO_CAP', factoryCode: 'D' });
    expect(manualBlock(options({ viewed: factory(1, 'D', 0) }), 'IN')).toBeNull();
    expect(manualBlock(options({ partners: [factory(2, 'R', 0)] }), 'IN')).toEqual({ kind: 'ZERO_CAP', factoryCode: null });
    expect(manualBlock(options(), 'OUT')).toBeNull();
  });

  it('AC-SUP-15.11: nhà máy có trần 0 vẫn hiện trong danh sách nhưng không chọn được ở chiều Nhận về', () => {
    expect(dialog).toMatch(/const closed = direction === 'IN' && f\.capKg === 0;/);
    expect(dialog).toMatch(/<option key=\{f\.factoryId\} value=\{f\.factoryId\} disabled=\{closed\}>/);
  });
});

describe('Chỉ đường bật theo dõi cặp (BR-71, Q-133 phương án A, AC-SUP-15.28, .29)', () => {
  const planner = { permissions: ['transfer-request.create', 'catalog.view', 'factory-material.edit'], factoryScope: 'ALL' };
  const noEdit = { permissions: ['transfer-request.create', 'catalog.view'], factoryScope: 'ALL' };
  const editNoCatalog = { permissions: ['transfer-request.create', 'factory-material.edit'], factoryScope: 'ALL' };

  it('AC-SUP-15.28: chiều Chuyển đi luôn có câu chỉ đường, kể cả khi danh sách có nhà máy; chiều Nhận về có nhà máy thì không', () => {
    expect(manualTrackingHint(planner, 'OUT', null)).toEqual({ linkTo: TRACKED_PAIRS_PATH });
    expect(manualTrackingHint(planner, 'OUT', { kind: 'ZERO_CAP', factoryCode: 'D' })).toEqual({ linkTo: TRACKED_PAIRS_PATH });
    expect(manualTrackingHint(planner, 'IN', null)).toBeNull();
    expect(manualTrackingHint(planner, 'IN', { kind: 'ZERO_CAP', factoryCode: null })).toBeNull();
  });

  it('AC-SUP-15.28: danh sách nhà máy còn lại rỗng → có câu chỉ đường ở cả hai chiều', () => {
    const block = manualBlock(options({ partners: [] }), 'IN');
    expect(manualTrackingHint(planner, 'IN', block)).toEqual({ linkTo: TRACKED_PAIRS_PATH });
    expect(manualTrackingHint(planner, 'OUT', block)).toEqual({ linkTo: TRACKED_PAIRS_PATH });
  });

  it('AC-SUP-15.29: link tới Danh mục › Cặp theo dõi chỉ khi có factory-material.edit và catalog.view; thiếu thì chỉ có câu, không link', () => {
    expect(TRACKED_PAIRS_PATH).toBe('/catalog?tab=pairs');
    expect(manualTrackingHint(noEdit, 'OUT', null)).toEqual({ linkTo: null });
    expect(manualTrackingHint(editNoCatalog, 'OUT', null)).toEqual({ linkTo: null });
    expect(manualTrackingHint(null, 'OUT', null)).toEqual({ linkTo: null });
    expect(dialog).toMatch(/trackingHint\.linkTo && \(\s*<Link to=\{trackingHint\.linkTo\}/);
  });

  it('AC-SUP-15.28: câu VI/EN nêu hai đường (bật ở Danh mục, thêm vào Plant Items rồi nạp lại Master Data); không nhắc thao tác chưa có ở bản 3', () => {
    expect(vi.manual.trackingHint).toContain('Danh mục › Cặp theo dõi');
    expect(vi.manual.trackingHint).toContain('nạp lại Master Data');
    expect(en.manual.trackingHint).toContain('Catalog › Tracked pairs');
    expect(en.manual.trackingHint).toContain('re-import Master Data');
    expect(vi.manual.trackingHint).not.toMatch(/tick/i);
  });
});

describe('Phân loại lỗi của API tạo (AC-SUP-15.6, .8, .12)', () => {
  it('AC-SUP-15.8: 400 có confirmBelowWarning → bước cảnh báo, số liệu đọc nguyên từ details', () => {
    expect(classifyManualFailure(new ApiError(400, 'VALIDATION_ERROR', 'Cần xác nhận', warningDetails))).toEqual({
      kind: 'warning',
      warning: { requestedKg: 3001, remainingKg: 1499, reserveKg: 1500, capKg: 4500 },
    });
  });

  it('AC-SUP-15.8: thiếu số trong details thì không mở bước cảnh báo với số rỗng', () => {
    const broken = warningDetails.filter((d) => d.field !== 'remainingKg');
    expect(classifyManualFailure(new ApiError(400, 'VALIDATION_ERROR', 'Cần xác nhận', broken)).kind).toBe('other');
  });

  it('AC-SUP-15.6: 400 có maxKg → báo số kg tối đa của server, kể cả tối đa 0 kg (AC-SUP-15.11)', () => {
    expect(classifyManualFailure(new ApiError(400, 'VALIDATION_ERROR', 'Vượt trần', [{ field: 'maxKg', message: '4500' }]))).toEqual({ kind: 'overCap', maxKg: 4500 });
    expect(classifyManualFailure(new ApiError(400, 'VALIDATION_ERROR', 'Vượt trần', [{ field: 'maxKg', message: '0' }]))).toEqual({ kind: 'overCap', maxKg: 0 });
  });

  it('AC-SUP-15.12: 409 → xung đột, có nút tải lại số liệu; tải lại không xóa dữ liệu đã nhập', () => {
    expect(classifyManualFailure(new ApiError(409, 'CONFLICT', 'Số liệu vừa đổi'))).toEqual({ kind: 'conflict' });
    expect(dialog).toMatch(/failure\.kind === 'conflict' && \(\s*<Button size="sm" onClick=\{reload\}>/);
    expect(/const reload = \(\) => \{[\s\S]*?\};/.exec(dialog)?.[0]).not.toMatch(/setKgText|setPartnerId|setDirection/);
    expect(dialog).toContain('setDateText((d) => d || data.needByDate)');
  });

  it('AC-SUP-15.12: mất kết nối, hết phiên và lỗi khác được phân loại riêng', () => {
    expect(classifyManualFailure(new ApiError(0, 'NETWORK_ERROR', 'x'))).toEqual({ kind: 'network' });
    expect(classifyManualFailure(new ApiError(401, 'UNAUTHORIZED', 'x'))).toEqual({ kind: 'session' });
    expect(classifyManualFailure(new ApiError(403, 'FORBIDDEN', 'Thiếu quyền'))).toMatchObject({ kind: 'other', message: 'Thiếu quyền' });
    expect(classifyManualFailure(new Error('x'))).toEqual({ kind: 'other', message: null });
  });

  it('AC-SUP-15.12: chống bấm hai lần bằng khóa đồng bộ trước khi gọi API', () => {
    expect(dialog).toMatch(/if \(sending\.current \|\| [^)]*\) return;\s+sending\.current = true;/);
  });
});

describe('Xác nhận dưới mức Cảnh báo (AC-SUP-15.9) và không tính ở giao diện (AC-SUP-15.24)', () => {
  it('AC-SUP-15.9: chỉ gửi cờ ở lần xác nhận, nút xác nhận khóa tới khi đánh dấu ô', () => {
    expect(dialog).toContain('...(confirmed ? { confirmBelowWarning: true } : {})');
    expect(dialog).toMatch(/disabled=\{!understood\} onClick=\{\(\) => send\(true\)\}/);
    expect(dialog).toMatch(/onClick=\{\(\) => send\(false\)\}/);
    expect(dialog).toMatch(/type="checkbox"[^>]*checked=\{understood\}/);
  });

  it('AC-SUP-15.24: bước cảnh báo chỉ mở từ phản hồi server, không so số kg với trần hay mức giữ', () => {
    expect(dialog).toMatch(/if \(f\.kind === 'warning'\) \{\s+setWarning\(f\.warning\);/);
    expect(dialog).not.toMatch(/\bkg\s*[<>]=?\s*\w*(cap|reserve|surplus)/i);
    expect(dialog).not.toMatch(/(capKg|warningReserveKg|surplusKg|availableKg|sentOutKg|plannedOutKg)\s*[-+*/]/);
    expect(dialog).not.toMatch(/[-+*/]\s*(route\.donor|options\.viewed)\.\w+Kg/);
    expect(dialog).not.toContain('surplusKg');
  });

  it('AC-SUP-15.20: hộp thoại hiện ngày chốt server trả, không gửi ngày chốt đang xem', () => {
    expect(dialog).toContain('date(options.snapshotDate)');
    expect(read('transfers/transferRequestApi.ts')).toMatch(/getManualTransferOptions\(params: \{ factoryId: number; materialId: number \}/);
  });
});

describe('Nút ở chi tiết cặp (AC-SUP-15.1, .3, .15, .16, .23)', () => {
  it('AC-SUP-15.15: thiếu mã quyền → không có nút', () => {
    expect(canCreateTransferRequest({ permissions: ['transfer-request.view'], factoryScope: 'ALL' })).toBe(false);
  });

  it('AC-SUP-15.16: phạm vi ASSIGNED → không có nút, kể cả có đủ mã quyền', () => {
    expect(canCreateTransferRequest({ permissions: ['transfer-request.create'], factoryScope: 'ASSIGNED' })).toBe(false);
    expect(canCreateTransferRequest({ permissions: ['transfer-request.create'], factoryScope: 'ALL' })).toBe(true);
  });

  it('AC-SUP-15.3: nút không phụ thuộc mức cảnh báo hay số dòng nguồn điều chuyển', () => {
    const conditions = body.split('\n').filter((l) => l.includes('ManualTransferButton label') || l.includes('const manualInline'));
    expect(conditions).toHaveLength(2);
    for (const line of conditions) expect(line).not.toMatch(/level|sourceList|sources\.state/);
    expect(body).toMatch(/\{canSources \? <ManualTransferButton/);
  });

  it('AC-SUP-15.23 (sửa 30/11/2026, UI-5): nút ở dòng cuối nhóm khối điều chuyển (chung dòng chữ mục rỗng) hoặc trong dòng chữ mục rỗng, không thêm hàng riêng', () => {
    expect(body).toMatch(/\{transferEmptyParts\.join\(' · '\)\}<\/p>\s*\{canSources \? <ManualTransferButton/);
    expect(body).toMatch(/const manualInline = canSources && !showTransferBlocks \?/);
    expect(body).toContain('manualInline && text === manualHostText');
    expect(sections).toMatch(/after:absolute after:-inset-x-1 after:-inset-y-2\.5/); // vùng bấm rộng hơn mà không làm cao dòng
  });

  it('AC-SUP-15.1: tạo xong sang tab đề nghị đã lọc theo cặp và làm nổi dòng vừa tạo; luồng Tạo TO không đổi', () => {
    expect(pairCreatedPath(1, 9, 77)).toContain('highlight=77');
    expect(body.match(/navigate\(pairCreatedPath\(p\.factoryId, p\.materialId, r\.transferRequestId\)\)/g)).toHaveLength(2);
    expect(body).toContain('<CreateTransferRequestDialog');
  });
});

describe('Song ngữ và trợ năng (AC-SUP-15.21, .22)', () => {
  it('AC-SUP-15.21: nhãn đúng đặc tả ở VI và EN', () => {
    expect([vi.manual.trigger, vi.manual.out, vi.manual.in]).toEqual(['Chuyển hàng', 'Chuyển đi', 'Nhận về']);
    expect([en.manual.trigger, en.manual.out, en.manual.in]).toEqual(['Transfer stock', 'Send out', 'Receive']);
  });

  it('AC-SUP-15.21: VI và EN đủ cùng bộ khóa, chữ tiếng Anh không trùng tiếng Việt', () => {
    expect(Object.keys(en.manual).sort()).toEqual(Object.keys(vi.manual).sort());
    const same = Object.keys(vi.manual).filter((k) => typeof vi.manual[k as keyof typeof vi.manual] === 'string' && vi.manual[k as keyof typeof vi.manual] === en.manual[k as keyof typeof en.manual]);
    expect(same).toEqual(['route'].filter((k) => vi.manual[k as 'route'] === en.manual[k as 'route']));
  });

  it('AC-SUP-15.21: hộp thoại không có chữ tiếng Việt viết cứng', () => {
    const jsxText = [...dialog.matchAll(/>\s*([^<>{}\n]*[À-ỹ][^<>{}\n]*)\s*</g)].map((x) => x[1]);
    expect(jsxText).toEqual([]);
  });

  it('AC-SUP-15.22: chọn chiều bằng nhóm radio có legend, thông báo lỗi có role alert, ô nhập có nhãn', () => {
    expect(dialog).toMatch(/<fieldset[\s\S]*<legend[\s\S]*type="radio"/);
    expect(dialog).toContain('role="alert"');
    expect(dialog).toContain('<Field label={m.kg}');
    expect(sections).toMatch(/aria-label=\{aria\}/);
  });
});
