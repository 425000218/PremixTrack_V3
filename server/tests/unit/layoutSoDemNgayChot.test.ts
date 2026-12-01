// Thẻ "Ngày chốt" (B6, AC-LAY-08.x) và số đếm cạnh mục thanh bên (B7, AC-LAY-09.x).
// Phần logic thuần (client/src/layout/navCounts.ts, menu.ts, không import React) nạp lúc chạy và kiểm bằng số; phần giao diện đọc mã nguồn dạng văn bản
// (CI server không cài thư viện client). Đo trình duyệt thật: xem mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

interface Counts {
  positionCritical: number | null;
  transfersSent: number | null;
  purchaseRequestsSent: number | null;
}
interface NavLogic {
  NAV_COUNT_KEY: Record<string, string>;
  NAV_COUNT_CAP: number;
  navBadgeOf(item: { to: string }, counts: Counts | null): { key: string; count: number; text: string } | null;
}
const nav = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'layout/navCounts.ts')).href)) as NavLogic;
const menuMod = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'layout/menu.ts')).href)) as { MENU: { to: string; permission: string | null }[] };

describe('AC-LAY-09.1: số đếm thuần, không đếm ở giao diện', () => {
  it('navCounts.ts không import React/DOM; chỉ ba mục có số và đều là mục có trong MENU', () => {
    const src = strip(read('layout/navCounts.ts'));
    expect(src).not.toMatch(/from 'react/);
    expect(src).not.toMatch(/\b(document|window)\./);
    expect(nav.NAV_COUNT_KEY).toEqual({ '/position': 'positionCritical', '/transfers': 'transfersSent', '/purchase-requests': 'purchaseRequestsSent' });
    for (const to of Object.keys(nav.NAV_COUNT_KEY)) expect(menuMod.MENU.map((m) => m.to)).toContain(to);
  });

  it('giao diện không đếm: mã nguồn lớp bao và thanh bên không lọc hay đếm danh sách', () => {
    for (const f of ['layout/navCounts.ts', 'layout/navCountsApi.ts', 'layout/DataFreshnessChip.tsx']) {
      const src = strip(read(f));
      expect(src, f).not.toMatch(/\.filter\(|\.reduce\(/);
    }
  });
});

describe('AC-LAY-09.5: số 0, null và số lớn', () => {
  const counts: Counts = { positionCritical: 4, transfersSent: 0, purchaseRequestsSent: null };
  it('số 0 và null thì không có chip; số > 0 có chip', () => {
    expect(nav.navBadgeOf({ to: '/position' }, counts)).toEqual({ key: 'positionCritical', count: 4, text: '4' });
    expect(nav.navBadgeOf({ to: '/transfers' }, counts)).toBeNull();
    expect(nav.navBadgeOf({ to: '/purchase-requests' }, counts)).toBeNull();
  });
  it('mục không có số, chưa tải xong (null) hoặc số không hợp lệ thì không có chip', () => {
    expect(nav.navBadgeOf({ to: '/blocks' }, counts)).toBeNull();
    expect(nav.navBadgeOf({ to: '/position' }, null)).toBeNull();
    expect(nav.navBadgeOf({ to: '/position' }, { ...counts, positionCritical: Number.NaN })).toBeNull();
    expect(nav.navBadgeOf({ to: '/position' }, { ...counts, positionCritical: -1 })).toBeNull();
  });
  it('vượt 99 thì hiện "99+"', () => {
    expect(nav.NAV_COUNT_CAP).toBe(99);
    expect(nav.navBadgeOf({ to: '/position' }, { ...counts, positionCritical: 99 })?.text).toBe('99');
    expect(nav.navBadgeOf({ to: '/position' }, { ...counts, positionCritical: 100 })?.text).toBe('99+');
  });
});

describe('AC-LAY-09.4, .6, .7: giao diện thanh bên', () => {
  const sidebar = read('layout/Sidebar.tsx');
  it('Nguy cấp dùng nền đỏ nhạt chữ đỏ (token danger-soft); hai số kia dùng nền xanh nhạt; không mã màu cứng', () => {
    expect(sidebar).toMatch(/positionCritical[\s\S]{0,120}bg-danger-soft text-danger-soft-fg/);
    expect(sidebar).toMatch(/bg-primary-tint text-primary/);
    expect(strip(sidebar)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
  it('thu gọn: chấm nhỏ thay chip, có tên truy cập đầy đủ; mở rộng: chip có chữ cho trình đọc màn hình', () => {
    expect(sidebar).toContain('data-nav-dot');
    expect(sidebar).toContain('data-nav-count');
    expect(sidebar).toMatch(/aria-label=\{collapsed \? \(badgeText/);
    expect(sidebar).toContain('sr-only');
  });
  // Sửa 01/12/2026 (AC-LAY-09.6 mới, chủ dự án duyệt tăng tốc tải): bỏ tải theo mỗi lần đổi trang, thay bằng một bản dùng chung
  // làm mới theo chu kỳ và sau thao tác ghi. Hành vi chu kỳ kiểm ở clientDataCache.test.ts.
  it('AppLayout lấy số từ bản dùng chung, không phụ thuộc đường dẫn; ngăn kéo cũng nhận số', () => {
    const layout = read('layout/AppLayout.tsx');
    expect(layout).toContain('useNavCounts(user !== null)');
    expect(layout).toMatch(/<NavDrawer items=\{navItems\} counts=\{navCounts\}/);
    const api = strip(read('layout/navCountsApi.ts'));
    expect(api).toContain('createLiveResource<NavCounts>');
    expect(api).toContain('registerLive(navCountsResource)');
    expect(api).not.toContain('refreshKey');
  });
});

describe('AC-LAY-08.1, .3, .5: thẻ Ngày chốt', () => {
  const chip = read('layout/DataFreshnessChip.tsx');
  it('chỉ gọi API khi có dashboard.view hoặc position.view; không có quyền thì không vẽ', () => {
    expect(chip).toContain("can(user, 'dashboard.view') || can(user, 'position.view')");
    expect(chip).toContain('useDataFreshness(allowed)'); // thiếu quyền thì không đăng ký nên không gọi API
    expect(read('api/useLiveResource.ts')).toContain('enabled ? resource.subscribe(listener)');
    expect(chip).toMatch(/if \(!allowed \|\| data === null\) return null;/);
  });
  it('độ cũ lấy từ cờ server (isStale, ageDays); giao diện không so ngày, không đọc đồng hồ', () => {
    const src = strip(chip);
    expect(src).toContain('data.isStale');
    expect(src).not.toMatch(/Date\.now|new Date\(\)|getTime\(\)|today/);
  });
  it('màu chấm dùng token có sẵn: xanh thương hiệu (primary), vàng (highlight), xám; không mã màu cứng', () => {
    expect(chip).toContain("fresh: 'bg-primary', stale: 'bg-highlight', empty: 'bg-line-strong'");
    expect(strip(chip)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
  it('bảng liệt kê đủ 6 loại file, tên riêng giữ nguyên hai ngôn ngữ', () => {
    for (const label of ["'On Hand'", "'Movement'", "'PO Pending'", "'PO Receipt'", "'Transfer Order'", "'Forecast'"]) expect(chip).toContain(label);
  });
  it('mở bảng thì tải lại (AC-LAY-08.2)', () => {
    expect(chip).toContain('if (!open) dataFreshnessResource.refresh();');
  });
  it('chip nằm cạnh chuông ở thanh trên', () => {
    expect(read('layout/AppLayout.tsx')).toMatch(/<DataFreshnessChip \/>\s*<NotificationBell \/>/);
  });
});
