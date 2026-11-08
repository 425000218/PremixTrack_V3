// AC-SUP-11.7: nút "Chọn cho mọi nhà máy của file" (Q-075 phần 3). Logic thuần import thẳng từ client/src; phần React kiểm bằng quét mã nguồn
// (theo thông lệ forecastVersionUi.test.ts, client chưa có bộ chạy component). PUT được mock: không ghi DB thật.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { fileGroupOf, planGroup, retryFailed, runBatch, showGroupButton, type BatchRow } from '../../../client/src/imports/forecastBatchLogic.js';
import { en as enImports, vi as viImports } from '../../../client/src/i18n/messages/imports.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8');
const C = '2026-10-25';

const row = (factoryId: number, factoryCode: string, over: Partial<BatchRow> = {}): BatchRow => ({
  periodMonth: '2026-10-01',
  factoryId,
  factoryCode,
  versionDate: '2026-10-20',
  batchId: 7,
  usage: 'DEFAULT',
  selectable: true,
  ...over,
});
const file = [row(3, 'GL'), row(1, 'BD'), row(2, 'HN')];

describe('AC-SUP-11.7: gom nhóm theo file (tháng, ngày bản, đợt nạp)', () => {
  it('chỉ lấy dòng cùng tháng, ngày bản và batchId; sắp theo mã nhà máy', () => {
    const other = [row(4, 'XX', { versionDate: '2026-10-13' }), row(5, 'YY', { batchId: 9 }), row(6, 'ZZ', { periodMonth: '2026-11-01' })];
    expect(fileGroupOf([...file, ...other], file[0]!).map((r) => r.factoryCode)).toEqual(['BD', 'GL', 'HN']);
  });
  it('ẩn nút khi bảng hiện đầy đủ và file chỉ có một nhà máy; hiện khi nhóm ≥ 2 hoặc bảng bị lọc/phân trang (nhóm có thể thiếu)', () => {
    const full = { factoryFilter: false, searching: false, totalPages: 1 };
    expect(showGroupButton(1, full)).toBe(false);
    expect(showGroupButton(2, full)).toBe(true);
    expect(showGroupButton(1, { ...full, totalPages: 3 })).toBe(true);
    expect(showGroupButton(1, { ...full, factoryFilter: true })).toBe(true);
    expect(showGroupButton(1, { ...full, searching: true })).toBe(true);
  });
});

describe('AC-SUP-11.7: điều kiện bật/tắt nút', () => {
  it('chọn: mọi nhà máy selectable + có import.run → bật, đủ nhà máy trong danh sách đổi', () => {
    const plan = planGroup(file, 'SELECT', C, true);
    expect(plan.enabled).toBe(true);
    expect(plan.targets.map((r) => r.factoryCode)).toEqual(['GL', 'BD', 'HN']);
    expect(plan.blockers).toEqual([]);
  });
  it('thiếu import.run → tắt', () => expect(planGroup(file, 'SELECT', C, false).enabled).toBe(false));
  it('có nhà máy không chọn được → tắt và nêu đúng nhà máy kèm lý do', () => {
    const g = [row(1, 'BD'), row(2, 'HN', { selectable: false, versionDate: '2026-10-30' }), row(3, 'GL', { selectable: false, periodMonth: '2026-08-01' })];
    const plan = planGroup(g, 'SELECT', C, true);
    expect(plan.enabled).toBe(false);
    expect(plan.blockers).toEqual([
      { factoryCode: 'HN', reason: 'AFTER_SNAPSHOT' },
      { factoryCode: 'GL', reason: 'MONTH' },
    ]);
  });
  it('chưa có ngày chốt → tắt (NO_SNAPSHOT)', () => {
    const plan = planGroup([row(1, 'BD', { selectable: false })], 'SELECT', null, true);
    expect(plan.enabled).toBe(false);
    expect(plan.blockers[0]!.reason).toBe('NO_SNAPSHOT');
  });
  it('nhà máy đã "Đã chọn" file này được bỏ qua; tất cả đã chọn → tắt (không còn gì để đổi)', () => {
    const mixed = [row(1, 'BD', { usage: 'SELECTED' }), row(2, 'HN')];
    const plan = planGroup(mixed, 'SELECT', C, true);
    expect(plan.targets.map((r) => r.factoryCode)).toEqual(['HN']);
    expect(plan.skipped.map((r) => r.factoryCode)).toEqual(['BD']);
    expect(planGroup([row(1, 'BD', { usage: 'SELECTED' })], 'SELECT', C, true).enabled).toBe(false);
  });
  it('về mặc định: chỉ nhà máy đang "Đã chọn" file này; không cần selectable; không có nhà máy nào → tắt', () => {
    const g = [row(1, 'BD', { usage: 'SELECTED', selectable: false }), row(2, 'HN', { usage: 'SELECTED' }), row(3, 'GL')];
    const plan = planGroup(g, 'RESET', C, true);
    expect(plan.enabled).toBe(true);
    expect(plan.targets.map((r) => r.factoryCode)).toEqual(['BD', 'HN']);
    expect(planGroup(file, 'RESET', C, true).enabled).toBe(false);
    expect(planGroup(g, 'RESET', C, false).enabled).toBe(false);
  });
});

describe('AC-SUP-11.7: chạy tuần tự, lỗi từng phần, thử lại (PUT mock)', () => {
  const err = (status: number) => Object.assign(new Error(`HTTP ${status}`), { status });

  it('gọi PUT lần lượt từng nhà máy, mỗi nhà máy một lần, thân yêu cầu giống chọn lẻ, báo tiến độ n/N', async () => {
    const order: number[] = [];
    let inFlight = 0;
    let maxInFlight = 0;
    const put = vi.fn(async (b: { factoryId: number }) => {
      inFlight++;
      maxInFlight = Math.max(maxInFlight, inFlight);
      await Promise.resolve();
      order.push(b.factoryId);
      inFlight--;
    });
    const progress: [number, number][] = [];
    const res = await runBatch(file, 'SELECT', put, (n, t) => progress.push([n, t]));
    expect(order).toEqual([3, 1, 2]);
    expect(maxInFlight).toBe(1);
    expect(put).toHaveBeenNthCalledWith(1, { periodMonth: '2026-10', factoryId: 3, versionDate: '2026-10-20' });
    expect(progress).toEqual([[1, 3], [2, 3], [3, 3]]);
    expect(res.done).toHaveLength(3);
    expect(res.failed).toEqual([]);
  });
  it('về mặc định gửi versionDate null', async () => {
    const put = vi.fn(async () => undefined);
    await runBatch([file[0]!], 'RESET', put);
    expect(put).toHaveBeenCalledWith({ periodMonth: '2026-10', factoryId: 3, versionDate: null });
  });
  it('lỗi 403/404/409/400 của một nhà máy không dừng các nhà máy sau; nhà máy đã xong được giữ; lỗi mang đúng mã', async () => {
    const codes: Record<number, number> = { 1: 404, 2: 409 };
    const put = vi.fn(async (b: { factoryId: number }) => {
      if (codes[b.factoryId]) throw err(codes[b.factoryId]!);
    });
    const res = await runBatch(file, 'SELECT', put);
    expect(put).toHaveBeenCalledTimes(3);
    expect(res.done.map((r) => r.factoryCode)).toEqual(['GL']);
    expect(res.failed.map((f) => [f.row.factoryCode, f.status])).toEqual([['BD', 404], ['HN', 409]]);
    const d = await runBatch([file[0]!], 'SELECT', async () => { throw err(403); });
    expect(d.failed[0]!.status).toBe(403);
    const b = await runBatch([file[0]!], 'SELECT', async () => { throw err(400); });
    expect(b.failed[0]!.status).toBe(400);
  });
  it('lỗi mạng (không có mã) → status 0, vẫn chạy tiếp', async () => {
    const put = vi.fn(async (b: { factoryId: number }) => {
      if (b.factoryId === 3) throw new Error('network');
    });
    const res = await runBatch(file, 'SELECT', put);
    expect(res.failed.map((f) => f.status)).toEqual([0]);
    expect(res.done).toHaveLength(2);
  });
  it('401 dừng cả mẻ: nhà máy chưa chạy tính là lỗi 401, không gọi thêm PUT', async () => {
    const put = vi.fn(async () => {
      throw err(401);
    });
    const res = await runBatch(file, 'SELECT', put);
    expect(put).toHaveBeenCalledTimes(1);
    expect(res.failed.map((f) => f.status)).toEqual([401, 401, 401]);
  });
  it('thử lại chỉ chạy các nhà máy lỗi, gộp kết quả với lần trước', async () => {
    let fail = true;
    const put = vi.fn(async (b: { factoryId: number }) => {
      if (b.factoryId === 1 && fail) throw err(409);
    });
    const first = await runBatch(file, 'SELECT', put);
    expect(first.failed.map((f) => f.row.factoryCode)).toEqual(['BD']);
    put.mockClear();
    fail = false;
    const second = await retryFailed(first, 'SELECT', put);
    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith({ periodMonth: '2026-10', factoryId: 1, versionDate: '2026-10-20' });
    expect(second.failed).toEqual([]);
    expect(second.done.map((r) => r.factoryCode).sort()).toEqual(['BD', 'GL', 'HN']);
  });
  it('thử lại mà vẫn lỗi → còn đúng nhà máy đó', async () => {
    const put = vi.fn(async () => {
      throw err(404);
    });
    const first = await runBatch([file[1]!], 'SELECT', put);
    const second = await retryFailed(first, 'SELECT', put);
    expect(second.failed.map((f) => f.row.factoryCode)).toEqual(['BD']);
    expect(second.done).toEqual([]);
  });
});

describe('AC-SUP-11.7: giao diện (mã nguồn) và i18n', () => {
  const dialog = read('imports/ForecastGroupDialog.tsx');
  const panel = read('imports/ForecastVersionsPanel.tsx');

  it('dùng API sẵn có: PUT chọn từng nhà máy (selectForecastFinal), không thêm endpoint; nhật ký mỗi nhà máy một dòng', () => {
    expect(dialog).toContain('selectForecastFinal');
    expect(dialog).toMatch(/runBatch\(plan\.targets/);
    expect(dialog).toMatch(/retryFailed\(/);
    expect(read('imports/importsApi.ts')).not.toMatch(/forecast\/selection\/batch|selection\/group/);
  });
  it('hộp xác nhận nêu tháng, ngày bản, danh sách nhà máy, ngày hiệu lực, hệ quả; khóa nút khi chạy; tiến độ n/N; lỗi từng phần và nút thử lại', () => {
    for (const k of ['g.selectBody', 'g.factories(', 'v.confirm.effective', 'g.impact(', 'g.progress(', 'g.retry', 'g.failedTitle']) expect(dialog).toContain(k);
    expect(dialog).toMatch(/disabled=\{busy\}/);
    expect(dialog).toMatch(/loading=\{busy\}/);
    expect(dialog).toContain('busy ? () => undefined : onClose');
    expect(dialog).toContain('role="alert"');
    expect(dialog).toContain('aria-live="polite"');
    expect(dialog).toContain('<progress');
  });
  it('hành động theo file nằm trong menu "⋯" (không nút lớn lặp ở từng dòng): aria-haspopup/expanded, Esc, mũi tên, vùng bấm ≥ 40px ở màn hẹp', () => {
    const menu = read('imports/RowMenu.tsx');
    expect(panel).toContain('<RowMenu');
    expect(panel).toContain('v.group.menu(');
    expect(panel).not.toMatch(/\{groupLabel\}/);
    for (const k of ['aria-haspopup="menu"', 'aria-expanded={open}', 'role="menu"', 'role="menuitem"', "'Escape'", "'ArrowDown'", 'max-md:size-10', 'min-h-10', "position: 'fixed'"]) expect(menu).toContain(k);
    expect(panel).toContain('max-w-36 truncate');
  });
  it('hồi quy 375px: ô Thao tác có `relative` vì span `sr-only` (position: absolute) trong khung cuộn ngang sẽ thoát cắt và kéo rộng trang (đo: 558px)', () => {
    expect(panel).toMatch(/<div className="relative flex items-center gap-1\.5 whitespace-nowrap">/);
    expect(panel).toContain('className="sr-only"');
  });
  it('bảng: tải lại bảng sau khi chạy (onChanged → version), quyền import.run lấy từ canRun', () => {
    expect(panel).toContain('<ForecastGroupDialog');
    expect(panel).toMatch(/onChanged=\{\(\) => setVersion/);
    expect(dialog).toMatch(/planGroup\(group, action, latest, canRun\)/);
  });
  it('màu theo token thương hiệu, không mã màu cứng', () => {
    expect(dialog).not.toMatch(/#[0-9a-fA-F]{3,6}\b|rgb\(/);
  });
  it('chuỗi VI/EN đủ và nêu hệ quả', () => {
    const v = viImports.forecast.versions.group;
    const e = enImports.forecast.versions.group;
    expect(Object.keys(e).sort()).toEqual(Object.keys(v).sort());
    expect(v.select).toBe('Chọn cho mọi nhà máy của file');
    expect(v.reset).toBe('Về mặc định cho mọi nhà máy của file');
    expect(v.impact('25/10/2026')).toContain('Số dự báo của các nhà máy này thay đổi từ ngày 25/10/2026');
    expect(v.progress(2, 5)).toBe('Đang xử lý 2/5 nhà máy…');
    expect(v.blocked('HN, GL', 'lý do')).toContain('HN, GL');
    expect(e.impact('25/10/2026')).toContain('changes from 25/10/2026');
    expect(e.progress(2, 5)).toBe('Processing 2/5 factories…');
  });
});
