// Chế độ thanh bên trái (AC-LAY-01.x; chủ dự án yêu cầu 08/11/2026). client/src/layout/sidebar/sidebarMode.ts là hàm thuần nên nạp lúc chạy
// như columnPrefs.test.ts; phần JSX (Sidebar.tsx, AppLayout.tsx) kiểm tĩnh bằng đọc mã. Trình duyệt thật: xem mô tả PR (NOT_RUN ở phiên code).
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

type Mode = 'full' | 'rail' | 'hidden';
interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}
interface Mod {
  SIDEBAR_MODES: readonly Mode[];
  sidebarKey(userId: number | null): string;
  nextSidebarMode(m: Mode): Mode;
  defaultSidebarMode(wide: boolean): Mode;
  readSidebarMode(store: Store | null, userId: number | null): Mode | null;
  writeSidebarMode(store: Store | null, userId: number | null, m: Mode): boolean;
}
const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const m = (await import(pathToFileURL(path.join(clientSrc, 'layout/sidebar/sidebarMode.ts')).href)) as Mod;

function fakeStore(initial: Record<string, string> = {}): Store {
  const data = { ...initial };
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => void (data[k] = v) };
}
const throwing: Store = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

describe('AC-LAY-01.2: ba trạng thái xoay vòng', () => {
  it('full → rail → hidden → full', () => {
    expect(m.SIDEBAR_MODES).toEqual(['full', 'rail', 'hidden']);
    expect(m.nextSidebarMode('full')).toBe('rail');
    expect(m.nextSidebarMode('rail')).toBe('hidden');
    expect(m.nextSidebarMode('hidden')).toBe('full');
  });
  it('mặc định theo độ rộng: ≥1024px đầy đủ, 768–1023px dải biểu tượng (AC-ALL-07.3)', () => {
    expect(m.defaultSidebarMode(true)).toBe('full');
    expect(m.defaultSidebarMode(false)).toBe('rail');
  });
});

describe('AC-LAY-01.5: nhớ theo người dùng, kho hỏng không lỗi', () => {
  it('khóa theo người dùng: premixtrack_sidebar:u<mã>', () => {
    expect(m.sidebarKey(7)).toBe('premixtrack_sidebar:u7');
    expect(m.sidebarKey(null)).toBe('premixtrack_sidebar:u0');
  });
  it('ghi rồi đọc lại đúng; hai người dùng không lẫn', () => {
    const s = fakeStore();
    expect(m.writeSidebarMode(s, 1, 'rail')).toBe(true);
    expect(m.writeSidebarMode(s, 2, 'hidden')).toBe(true);
    expect(m.readSidebarMode(s, 1)).toBe('rail');
    expect(m.readSidebarMode(s, 2)).toBe('hidden');
    expect(m.readSidebarMode(s, 3)).toBeNull();
  });
  it('giá trị lạ/hỏng hoặc không có kho → null (dùng mặc định); kho ném lỗi cả đọc lẫn ghi không làm vỡ', () => {
    expect(m.readSidebarMode(fakeStore({ 'premixtrack_sidebar:u1': '{"x":1}' }), 1)).toBeNull();
    expect(m.readSidebarMode(fakeStore({ 'premixtrack_sidebar:u1': 'collapsed' }), 1)).toBeNull();
    expect(m.readSidebarMode(null, 1)).toBeNull();
    expect(m.readSidebarMode(throwing, 1)).toBeNull();
    expect(m.writeSidebarMode(throwing, 1, 'rail')).toBe(false);
    expect(m.writeSidebarMode(null, 1, 'rail')).toBe(false);
  });
});

describe('AC-LAY-01.1, .3, .4: Sidebar và AppLayout (kiểm tĩnh)', () => {
  const sidebar = strip(read('layout/Sidebar.tsx'));
  const layout = strip(read('layout/AppLayout.tsx'));

  it('AC-LAY-01.2: bề rộng 256 / 80 / 0 và chuyển 200ms, tắt khi giảm chuyển động', () => {
    expect(sidebar).toContain("mode === 'full' ? 'w-64' : mode === 'rail' ? 'w-20' : 'w-0'");
    expect(sidebar).toContain('transition-[width] duration-200 ease-in-out motion-reduce:transition-none');
    expect(sidebar).toContain("inert={mode === 'hidden'}"); // ẩn hẳn thì không nhận tiêu điểm
  });
  it('AC-LAY-03.1, .2: aside tự dính đỉnh + cao khung nhìn; nav cuộn riêng; logo ở đầu cố định', () => {
    const aside = sidebar.match(/<aside[\s\S]*?>/)?.[0] ?? '';
    expect(aside).toContain('sticky top-0');
    expect(aside).toContain('h-dvh');
    expect(aside).toContain('self-start'); // không bị flex kéo cao bằng nội dung trang
    // `sticky` ở phần tử con bị `overflow-hidden` của aside vô hiệu: không được quay lại cấu trúc cũ.
    expect(sidebar).not.toContain('sticky top-0 flex h-screen');
    // Sửa 02/12/2026 (AC-ALL-07.25): lớp của khung cuộn nằm ở hằng SCROLL_AREA dùng chung cho thanh bên và ngăn kéo.
    expect(sidebar).toContain("const SCROLL_AREA = 'min-h-0 flex-1 overflow-y-auto");
    expect(sidebar).toMatch(/<SidebarBrand[\s\S]*\$\{SCROLL_AREA\}[\s\S]*<NavList/);
    expect(sidebar).toContain('shrink-0 items-center border-b border-line'); // khối logo shrink-0
    expect(layout).not.toMatch(/(?<![:\w-])overflow-(y-)?(auto|hidden|scroll)/); // dưới 768px khung ngoài không tạo vùng cuộn (chỉ md: trở lên, AC-LAY-06.8)
  });
  it('AC-LAY-01.3: rail — mọi mục có aria-label + title, aria-current cho mục đang chọn, ô 45×42 bo góc nhỏ', () => {
    expect(sidebar).toContain('aria-label={collapsed ? (badgeText ? `${label}, ${badgeText}` : label) : undefined}'); // B7: tên truy cập kèm số đếm khi có
    expect(sidebar).toContain('title={collapsed ? (badgeText ? `${label}: ${badgeText}` : label) : undefined}');
    expect(sidebar).toContain("aria-current={active ? 'page' : undefined}");
    expect(sidebar).not.toContain('newTabLabel'); // Tài liệu API đã chuyển sang menu người dùng (AC-LAY-02.6)
    expect(sidebar).toContain('h-[42px] w-[45px]');
    expect(sidebar).toContain('rounded-md');
    expect(sidebar).toContain("collapsed={mode !== 'full'}");
  });
  it('AC-LAY-01.1: nút xoay vòng ở thanh trên (header), có aria-expanded, aria-controls và nhãn đổi theo trạng thái', () => {
    expect(layout).toMatch(/<header[\s\S]*<SidebarToggle[\s\S]*<\/header>/);
    expect(sidebar).toContain("aria-expanded={mode === 'full'}");
    expect(sidebar).toContain('aria-controls={SIDEBAR_ID}');
    expect(sidebar).toContain("mode === 'full' ? t.toRail : mode === 'rail' ? t.hide : t.show");
    // Nút thu gọn cũ ở chân sidebar đã bỏ; từ 10/11/2026 chân chỉ chứa cụm VI/EN + sáng/tối (AC-LAY-06.1), không có nút thu gọn.
    expect(sidebar).not.toMatch(/border-t border-line p-2">\s*<(SidebarToggle|button)/);
  });
  it('AC-LAY-01.4: main giữ min-w-0 để co theo; dưới 768px vẫn là ngăn kéo, không đổi menu/quyền', () => {
    expect(layout).toContain('<main className="flex w-full min-w-0 flex-1');
    expect(layout).toContain('{isMd && !fullscreen && <Sidebar items={navItems} mode={sidebarMode} counts={navCounts} />}');
    expect(layout).toContain('{!isMd && drawerOpen && <NavDrawer');
    expect(layout).toContain('visibleMenu(MENU,');
  });
  it('AC-LAY-01.5: AppLayout đọc/ghi qua sidebarMode, không gọi localStorage trực tiếp', () => {
    expect(layout).toContain('readSidebarMode(sidebarStore(), userId)');
    expect(layout).toContain('writeSidebarMode(sidebarStore(), userId, next)');
    expect(layout).not.toMatch(/\blocalStorage\b/);
  });
  it('AC-LAY-01.6: nhãn VI/EN cho ba trạng thái', () => {
    const msg = read('i18n/messages/layout.ts');
    for (const k of ['toRail', 'hide', 'show']) expect(msg.match(new RegExp(`\\b${k}:`, 'g'))?.length).toBe(2);
    expect(existsSync(path.join(clientSrc, 'layout/sidebar/sidebarMode.ts'))).toBe(true);
  });
});
