// Thông báo nổi + chuông thông báo (chủ dự án yêu cầu 21/11/2026; AC-LAY-06.13 → .22).
// Phần logic thuần (client/src/notifications/toastQueue.ts, notificationLogic.ts, không import React) nạp lúc chạy và kiểm bằng số; phần giao diện đọc mã nguồn dạng văn bản
// (CI server không cài thư viện client). Đo trình duyệt thật (1536 px, 375 px, sáng/tối, VI/EN): xem mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

type Kind = 'success' | 'info' | 'warn' | 'error';
interface Toast {
  id: number;
  key?: string;
  kind: Kind;
  payload: string;
  expiresAt: number | null;
}
interface Queue {
  MAX_VISIBLE: number;
  TTL_MS: Record<Kind, number | null>;
  addToast(list: Toast[], item: { key?: string; kind: Kind; payload: string }, now: number, id: number): Toast[];
  dismissToast(list: Toast[], id: number): Toast[];
  dismissKey(list: Toast[], key: string): Toast[];
  expireToasts(list: Toast[], now: number, held: ReadonlySet<number>): Toast[];
}
interface Item {
  key: string;
  level: 'warn' | 'info' | 'todo';
  payload: string;
  signature: string;
  at: number;
  seen: boolean;
}
interface Logic {
  upsertNotification(list: Item[], item: { key: string; level: Item['level']; payload: string; signature?: string }, now: number): Item[];
  removeNotification(list: Item[], key: string): Item[];
  markSeen(list: Item[], key: string): Item[];
  markAllSeen(list: Item[]): Item[];
  unseenCount(list: Item[]): number;
  badgeLabel(count: number): string;
  MAX_ITEMS: number;
}
const q = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'notifications/toastQueue.ts')).href)) as Queue;
const n = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'notifications/notificationLogic.ts')).href)) as Logic;

describe('AC-LAY-06.22: logic thuần', () => {
  it('hai file logic không import React/DOM và không đọc đồng hồ', () => {
    for (const f of ['notifications/toastQueue.ts', 'notifications/notificationLogic.ts']) {
      const src = strip(read(f));
      expect(src, f).not.toMatch(/from 'react/);
      expect(src, f).not.toMatch(/\b(document|window)\./);
      expect(src, f).not.toMatch(/Date\.now|new Date/);
    }
  });

  it('AC-LAY-06.14: success/info tự tắt sau 5 giây; warn/error không tự tắt', () => {
    expect(q.TTL_MS).toEqual({ success: 5000, info: 5000, warn: null, error: null });
    const list = q.addToast(q.addToast(q.addToast([], { kind: 'success', payload: 'a' }, 1000, 1), { kind: 'warn', payload: 'b' }, 1000, 2), { kind: 'error', payload: 'c' }, 1000, 3);
    expect(list.map((x) => x.expiresAt)).toEqual([6000, null, null]);
    expect(q.expireToasts(list, 5999, new Set()).length).toBe(3);
    expect(q.expireToasts(list, 6000, new Set()).map((x) => x.id)).toEqual([2, 3]); // success hết hạn, warn/error ở lại mãi
    expect(q.expireToasts(list, 9_999_999, new Set()).map((x) => x.id)).toEqual([2, 3]);
  });

  it('AC-LAY-06.14: rê chuột/focus (held) thì gia hạn đủ 5 giây, thả ra thì tính lại từ lúc đó', () => {
    const list = q.addToast([], { kind: 'info', payload: 'a' }, 0, 1);
    const held = q.expireToasts(list, 4900, new Set([1]));
    expect(held[0].expiresAt).toBe(9900);
    expect(q.expireToasts(held, 9899, new Set()).length).toBe(1);
    expect(q.expireToasts(held, 9900, new Set()).length).toBe(0);
  });

  it('AC-LAY-06.14: cùng key thì thay thông báo cũ (không chồng thêm), không có key thì không thay', () => {
    let list: Toast[] = [];
    list = q.addToast(list, { key: 'k', kind: 'success', payload: 'lần 1' }, 0, 1);
    list = q.addToast(list, { key: 'k', kind: 'warn', payload: 'lần 2' }, 10, 2);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ id: 2, kind: 'warn', payload: 'lần 2', expiresAt: null });
    list = q.addToast(q.addToast(list, { kind: 'info', payload: 'x' }, 0, 3), { kind: 'info', payload: 'x' }, 0, 4);
    expect(list).toHaveLength(3);
  });

  it('AC-LAY-06.14: tối đa 4; đầy thì bỏ cái tự tắt cũ nhất, warn/error không bị đẩy ra trước, thông báo mới luôn được giữ', () => {
    expect(q.MAX_VISIBLE).toBe(4);
    let list: Toast[] = [];
    list = q.addToast(list, { kind: 'error', payload: 'e' }, 0, 1);
    list = q.addToast(list, { kind: 'success', payload: 's1' }, 0, 2);
    list = q.addToast(list, { kind: 'warn', payload: 'w' }, 0, 3);
    list = q.addToast(list, { kind: 'success', payload: 's2' }, 0, 4);
    list = q.addToast(list, { kind: 'info', payload: 'i' }, 0, 5);
    expect(list.map((x) => x.id)).toEqual([1, 3, 4, 5]); // s1 (tự tắt, cũ nhất) bị bỏ
    let only: Toast[] = [];
    for (let i = 1; i <= 5; i++) only = q.addToast(only, { kind: 'error', payload: `e${i}` }, 0, i);
    expect(only.map((x) => x.id)).toEqual([2, 3, 4, 5]); // toàn lỗi: bỏ cũ nhất
    const full = ['warn', 'warn', 'warn', 'warn'].reduce((l, k, i) => q.addToast(l, { kind: k as Kind, payload: String(i) }, 0, i + 1), [] as Toast[]);
    expect(q.addToast(full, { kind: 'success', payload: 'new' }, 0, 9).map((x) => x.id)).toEqual([2, 3, 4, 9]); // mới tự tắt vẫn được giữ
  });

  it('dismissToast, dismissKey', () => {
    const list = q.addToast(q.addToast([], { key: 'a', kind: 'warn', payload: '1' }, 0, 1), { key: 'b', kind: 'warn', payload: '2' }, 0, 2);
    expect(q.dismissToast(list, 1).map((x) => x.id)).toEqual([2]);
    expect(q.dismissKey(list, 'b').map((x) => x.id)).toEqual([1]);
    expect(q.dismissKey(list, 'zzz')).toHaveLength(2);
  });

  it('AC-LAY-06.16: huy hiệu ẩn khi 0, hiện số 1..9, "9+" khi lớn hơn 9', () => {
    expect(n.badgeLabel(0)).toBe('');
    expect(n.badgeLabel(-1)).toBe('');
    expect(n.badgeLabel(1)).toBe('1');
    expect(n.badgeLabel(9)).toBe('9');
    expect(n.badgeLabel(10)).toBe('9+');
    expect(n.badgeLabel(250)).toBe('9+');
  });

  it('AC-LAY-06.18: upsert mục mới lên đầu, chưa xem; cùng chữ ký thì giữ đã xem/giờ/vị trí và chỉ cập nhật nội dung; khác chữ ký thì thành mới', () => {
    let list: Item[] = [];
    list = n.upsertNotification(list, { key: 'a', level: 'warn', payload: 'A1', signature: 's1' }, 100);
    list = n.upsertNotification(list, { key: 'b', level: 'todo', payload: 'B1', signature: 'x' }, 200);
    expect(list.map((x) => x.key)).toEqual(['b', 'a']);
    expect(n.unseenCount(list)).toBe(2);
    list = n.markSeen(list, 'a');
    expect(n.unseenCount(list)).toBe(1);
    list = n.upsertNotification(list, { key: 'a', level: 'warn', payload: 'A2', signature: 's1' }, 300);
    expect(list.find((x) => x.key === 'a')).toMatchObject({ payload: 'A2', seen: true, at: 100 });
    expect(list.map((x) => x.key)).toEqual(['b', 'a']);
    list = n.upsertNotification(list, { key: 'a', level: 'warn', payload: 'A3', signature: 's2' }, 400);
    expect(list.map((x) => x.key)).toEqual(['a', 'b']);
    expect(list[0]).toMatchObject({ payload: 'A3', seen: false, at: 400 });
    expect(list).toHaveLength(2); // không nhân đôi
  });

  it('AC-LAY-06.18: xóa từng mục, đánh dấu đã xem một mục / tất cả; không đổi thì giữ nguyên tham chiếu', () => {
    let list: Item[] = [];
    for (const k of ['a', 'b', 'c']) list = n.upsertNotification(list, { key: k, level: 'info', payload: k }, 1);
    expect(n.removeNotification(list, 'b').map((x) => x.key)).toEqual(['c', 'a']);
    expect(n.removeNotification(list, 'zzz')).toBe(list);
    const all = n.markAllSeen(list);
    expect(n.unseenCount(all)).toBe(0);
    expect(n.markAllSeen(all)).toBe(all);
    expect(n.badgeLabel(n.unseenCount(all))).toBe('');
  });

  it('danh sách chuông bị chặn ở MAX_ITEMS, mục cũ nhất bị bỏ', () => {
    let list: Item[] = [];
    for (let i = 0; i < n.MAX_ITEMS + 5; i++) list = n.upsertNotification(list, { key: `k${i}`, level: 'info', payload: '' }, i);
    expect(list).toHaveLength(n.MAX_ITEMS);
    expect(list[0].key).toBe(`k${n.MAX_ITEMS + 4}`);
    expect(list.some((x) => x.key === 'k0')).toBe(false);
  });
});

describe('AC-LAY-06.13 → .15: thông báo nổi (ToastHost)', () => {
  const src = read('notifications/ToastHost.tsx');
  const code = strip(src);

  it('góc dưới phải, trên hộp thoại (z-70 > z-60), chừa lề phải cho nút nổi về đầu/cuối trang, fixed nên không đẩy nội dung', () => {
    expect(code).toMatch(/fixed bottom-4[^"]*right-14[^"]*z-70/);
    expect(read('layout/ScrollJumpButtons.tsx')).toContain('right-1.5'); // nút nổi nằm trong 56px phải mà ToastHost chừa
    expect(read('ui/Dialog.tsx')).toContain('z-[60]');
  });

  it('role/aria-live: status + polite, lỗi alert + assertive; có nút đóng ✕ với aria-label; rê chuột/focus giữ lại', () => {
    expect(code).toContain("role={x.kind === 'error' ? 'alert' : 'status'}");
    expect(code).toContain("aria-live={x.kind === 'error' ? 'assertive' : 'polite'}");
    expect(code).toContain('aria-label={t.common.close}');
    for (const ev of ['onMouseEnter', 'onMouseLeave', 'onFocus', 'onBlur']) expect(code).toContain(ev);
  });

  it('màu chỉ từ biến vai trò của brand.css, không màu thô; hiệu ứng chỉ khi không chọn giảm chuyển động', () => {
    expect(code).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\b(?:bg|text|border)-(?:red|green|blue|amber|emerald|rose|yellow|slate|gray)-\d/);
    const brand = read('theme/brand.css');
    for (const role of ['success', 'info', 'warning', 'danger']) {
      expect(code).toContain(`bg-${role}-soft text-${role}-soft-fg`);
      expect(brand).toContain(`--${role}-soft:`);
      expect(brand).toContain(`--${role}-soft-fg:`);
    }
    expect(read('index.css')).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.toast-in/);
  });
});

describe('AC-LAY-06.16 → .19: chuông thông báo', () => {
  const code = strip(read('notifications/NotificationBell.tsx'));

  it('icon Bell, huy hiệu từ badgeLabel (ẩn khi rỗng), aria-label kèm số chưa xem', () => {
    expect(code).toContain('<Bell');
    expect(code).toContain('badgeLabel(unseen)');
    expect(code).toContain('{badge && (');
    expect(code).toContain('aria-label={n.button(unseen)}');
  });

  it('mở bảng: aria-expanded/aria-controls, focus vào bảng; Esc trả focus về nút; bấm ra ngoài đóng', () => {
    expect(code).toContain('aria-expanded={open}');
    expect(code).toContain('aria-controls={panelId}');
    expect(code).toContain('panelRef.current?.focus()');
    expect(code).toMatch(/e\.key === 'Escape'[\s\S]{0,80}setOpen\(false\);[\s\S]{0,40}buttonRef\.current\?\.focus\(\)/);
    expect(code).toContain("addEventListener('mousedown'");
    expect(code).toMatch(/max-md:fixed max-md:inset-x-3/); // dưới 768px không tràn lề
  });

  it('mỗi mục: icon mức, tiêu đề, nguồn · giờ, Xem danh sách / liên kết, xóa từng mục, đánh dấu đã xem', () => {
    for (const lv of ['warn', 'info', 'todo']) expect(code).toContain(`${lv}: {`);
    expect(code).toContain('fmt.dateTime(');
    expect(code).toContain('n.viewList');
    expect(code).toContain('<NavLink');
    expect(code).toContain('notify.remove(it.key)');
    expect(code).toContain('onClick={markAll}');
  });

  it('chỉ ở bộ nhớ phía client: không gọi API, không localStorage/sessionStorage', () => {
    for (const f of ['notifications/NotificationBell.tsx', 'notifications/NotificationProvider.tsx', 'notifications/ToastHost.tsx']) {
      const s = strip(read(f));
      expect(s, f).not.toMatch(/localStorage|sessionStorage|fetch\(|apiClient|from '\.\.\/api/);
    }
  });
});

describe('AC-LAY-06.13, .16, .21: gắn vào khung', () => {
  const layout = strip(read('layout/AppLayout.tsx'));

  it('provider gắn một lần ở AppLayout; chuông cạnh nút toàn màn hình, trong thanh trên (ẩn cùng thanh trên khi toàn màn hình)', () => {
    expect(layout).toContain('<NotificationProvider>');
    const header = layout.slice(layout.indexOf('<header'));
    expect(header.indexOf('<NotificationBell />')).toBeGreaterThan(0);
    expect(header.indexOf('<NotificationBell />')).toBeLessThan(header.indexOf('t.layout.fullscreen.enter'));
    expect(read('notifications/NotificationProvider.tsx').match(/<ToastHost/g)).toHaveLength(1); // ToastHost nằm ngoài thanh trên nên vẫn hiện khi toàn màn hình
  });

  it('nút "Xem danh sách" của thông báo nổi thoát toàn màn hình để chuông hiện', () => {
    expect(layout).toContain('useNotifyState()');
    expect(layout).toMatch(/if \(openRequest\) setFullscreen\(false\)/);
  });

  it('hook ổn định cho effect: useToast/useNotify dùng useMemo và useCallback, không đổi giữa các lần vẽ', () => {
    const p = strip(read('notifications/NotificationProvider.tsx'));
    expect(p).toContain('useMemo<Toast>');
    expect(p).toContain('useMemo<Notify>');
  });

  it('chữ VI + EN cho chuông và Kế hoạch giao', () => {
    const lay = read('i18n/messages/layout.ts');
    expect(lay.match(/notify: \{/g)).toHaveLength(2);
    expect(lay).toContain("title: 'Thông báo'");
    expect(lay).toContain("title: 'Notifications'");
    const dp = read('i18n/messages/deliveryPlans.ts');
    expect(dp.match(/notify: \{/g)).toHaveLength(2);
  });
});

describe('AC-LAY-06.19, .20: nguồn của chuông và Kế hoạch giao', () => {
  const page = strip(read('delivery-plans/DeliveryPlanPage.tsx'));

  it('Kế hoạch giao: kết quả lưu là thông báo nổi; không còn khối `notice` ngang trong trang', () => {
    expect(page).toContain('toast.success((m) => m.deliveryPlans.saved(');
    expect(page).toContain('toast.info((m) => m.deliveryPlans.nothingToSave');
    expect(page).not.toContain('setNotice');
    expect(page).not.toMatch(/\{notice && \(/);
  });

  it('cảnh báo vượt PO: toast warn có nút "Xem danh sách" mở chuông + mục chuông có danh sách; lưu lỗi: toast error', () => {
    expect(page).toContain("level: 'warn'");
    expect(page).toContain('toast.warn(');
    expect(page).toContain('m.deliveryPlans.overPo.show');
    expect(page).toContain('toast.error(');
    expect(page).toContain('toast.dismiss(OVER_PO_KEY)');
  });

  it('lỗi nhập liệu tại ô và lỗi form vẫn ở tại chỗ (cellErrors, saveErrors)', () => {
    expect(page).toContain('setCellErrors(invalidCells)');
    expect(page).toContain('setSaveErrors(');
    expect(page).toContain('{saveErrors.length > 0');
  });

  it('thay đổi chưa lưu là mục "việc chưa xong" (todo), tự gỡ khi hết thay đổi hoặc rời màn', () => {
    expect(page).toContain("level: 'todo'");
    expect(page).toMatch(/\} else notify\.remove\(UNSAVED_KEY\)/);
    expect(page).toMatch(/useEffect\(\(\) => \(\) => notify\.remove\(UNSAVED_KEY\), \[notify\]\)/);
  });

  it('BR-48: thanh "Dữ liệu cũ" GIỮ NGUYÊN ở mọi màn đang dùng, thêm mục cảnh báo trong chuông, hết cũ thì gỡ', () => {
    const stale = strip(read('data-freshness/StaleDataBanner.tsx'));
    expect(stale).toContain('<p role="status"'); // thanh vẫn hiển thị
    expect(stale).toContain('t.dataFreshness.staleTitle');
    expect(stale).toContain("level: 'warn'");
    expect(stale).toContain('notify.remove(STALE_KEY)');
    for (const f of ['dashboard/DashboardPage.tsx', 'home/HomePage.tsx', 'position/PositionPage.tsx', 'position/PositionDetailPage.tsx']) expect(read(f), f).toContain('<StaleDataBanner');
  });
});
