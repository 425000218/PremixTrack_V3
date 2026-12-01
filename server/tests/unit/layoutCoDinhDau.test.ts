// Cố định phần đầu khi cuộn + nút nổi về đầu/cuối (AC-LAY-06.7 → .12). Cách làm ban đầu (PR #210, dịch tiêu đề bằng JavaScript theo sự kiện scroll) bị nháy nên
// được thay (chủ dự án duyệt 25/11/2026) bằng: tiêu đề sticky CSS trong khung bảng cuộn hai chiều, bảng lấp phần màn hình còn lại từ 768px.
// Phần logic thuần (client/src/ui/stickyLogic.ts, không import React) nạp lúc chạy và kiểm bằng số; phần giao diện đọc mã nguồn dạng văn bản
// (CI server không cài thư viện client). Đo trình duyệt thật (1536 và 1900px, thường/toàn màn hình): xem mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

interface Logic {
  MAX_PINNED_REGION_RATIO: number;
  JUMP_IDLE_MS: number;
  canPinRegion(regionHeight: number, viewportHeight: number, ratio?: number): boolean;
  jumpState(scrollTop: number, scrollHeight: number, clientHeight: number): { scrollable: boolean; showUp: boolean; showDown: boolean };
  jumpTarget(direction: 'up' | 'down', scrollHeight: number, clientHeight: number): number;
  pickScrollTarget(rooms: number[]): number;
}
const modulePath = path.join(clientSrc, 'ui/stickyLogic.ts');
const m = (await import(/* @vite-ignore */ pathToFileURL(modulePath).href)) as Logic;

describe('AC-LAY-06.12: logic thuần', () => {
  it('file stickyLogic.ts không import React/DOM', () => {
    const src = strip(read('ui/stickyLogic.ts'));
    expect(src).not.toMatch(/from 'react/);
    expect(src).not.toMatch(/\b(document|window)\./);
  });

  it('jumpState: trang vừa khung nhìn → không có nút; ở đầu chỉ nút xuống; ở giữa cả hai; ở cuối chỉ nút lên', () => {
    expect(m.jumpState(0, 800, 800)).toEqual({ scrollable: false, showUp: false, showDown: false });
    expect(m.jumpState(0, 900, 800).scrollable).toBe(false); // dư 100px ≤ 120: coi như vừa
    expect(m.jumpState(0, 2000, 800)).toEqual({ scrollable: true, showUp: false, showDown: true });
    expect(m.jumpState(500, 2000, 800)).toEqual({ scrollable: true, showUp: true, showDown: true });
    expect(m.jumpState(1200, 2000, 800)).toEqual({ scrollable: true, showUp: true, showDown: false });
    expect(m.jumpState(60, 2000, 800).showUp).toBe(false); // trong 80px đầu vẫn là "đang ở đầu"
    expect(m.jumpState(1150, 2000, 800).showDown).toBe(false); // còn 50px tới cuối
  });

  it('jumpTarget: lên = 0, xuống = scrollHeight − clientHeight (không âm)', () => {
    expect(m.jumpTarget('up', 2000, 800)).toBe(0);
    expect(m.jumpTarget('down', 2000, 800)).toBe(1200);
    expect(m.jumpTarget('down', 500, 800)).toBe(0);
  });

  it('pickScrollTarget: trang cuộn được → vùng 0 (trang); trang vừa màn hình → khung bảng dư nhiều nhất; không vùng nào → -1', () => {
    expect(m.pickScrollTarget([900, 5000])).toBe(0); // trang cuộn được thì ưu tiên trang (cuộn tới bảng trước, rồi bảng cuộn tiếp)
    expect(m.pickScrollTarget([0, 600, 1800, 300])).toBe(2);
    expect(m.pickScrollTarget([40, 100])).toBe(-1); // cả hai dưới ngưỡng 120px
    expect(m.pickScrollTarget([])).toBe(-1);
    expect(m.pickScrollTarget([0])).toBe(-1);
  });

  it('không còn hàm dịch tiêu đề (headOffset, stickyLine) trong stickyLogic', () => {
    expect(strip(read('ui/stickyLogic.ts'))).not.toMatch(/headOffset|stickyLine/);
  });

  it('canPinRegion: phần đầu ≤ 40% khung nhìn mới dính', () => {
    expect(m.MAX_PINNED_REGION_RATIO).toBe(0.4);
    expect(m.canPinRegion(160, 870)).toBe(true);
    expect(m.canPinRegion(348, 870)).toBe(true);
    expect(m.canPinRegion(349, 870)).toBe(false);
    expect(m.canPinRegion(320, 812)).toBe(true); // 324,8
    expect(m.canPinRegion(330, 812)).toBe(false);
    expect(m.canPinRegion(100, 0)).toBe(false);
  });

  it('nút nổi mờ hẳn sau 2,5 giây đứng yên', () => {
    expect(m.JUMP_IDLE_MS).toBe(2500);
  });
});

const table = strip(read('ui/DataTable.tsx'));
const region = strip(read('ui/StickyHeaderRegion.tsx'));
const frame = strip(read('ui/StickyTableFrame.tsx'));
const layout = strip(read('layout/AppLayout.tsx'));
const jump = strip(read('layout/ScrollJumpButtons.tsx'));
const css = strip(read('index.css'));

describe('AC-LAY-06.7: phần đầu và tiêu đề bảng cố định khi cuộn', () => {
  it('DataTable bọc thanh lọc + beforeTable trong StickyHeaderRegion và bảng trong StickyTableFrame fill', () => {
    expect(table).toContain('<StickyHeaderRegion>');
    expect(table).toMatch(/<StickyHeaderRegion[\s\S]*props\.beforeTable[\s\S]*<\/StickyHeaderRegion>/);
    expect(table).toContain('<StickyTableFrame fill ');
    expect(table).toContain('</StickyTableFrame>');
  });
  it('tiêu đề dính bằng CSS thuần: [data-table-frame] thead th = sticky top-0 z-20; KHÔNG JavaScript dời tiêu đề (không scroll listener, không transform, không hook)', () => {
    expect(css).toMatch(/@layer base \{\s*\[data-table-frame\] thead th \{\s*position: sticky;\s*top: 0;\s*z-index: 20;\s*background-color: inherit;/);
    expect(frame).toContain('data-table-frame');
    expect(frame).not.toMatch(/useEffect|addEventListener|translateY|style\.transform|requestAnimationFrame|ResizeObserver|useStickyTableHead|headOffset/);
    expect(table).not.toMatch(/regionRef|useStickyTableHead/);
  });
  it('vùng dính: sticky dưới --sticky-top, z-30, shrink-0; không đọc scroll cửa sổ', () => {
    expect(region).toContain('sticky top-(--sticky-top) z-30');
    expect(region).toContain('shrink-0');
    expect(region).not.toMatch(/addEventListener\('scroll'|scrollY|data-stuck/);
  });
  it('AppLayout: --sticky-top = 0 từ 768px (thanh trên nằm ngoài khung cuộn) hoặc khi toàn màn hình, = --topbar-h dưới 768px; css có giá trị mặc định', () => {
    expect(layout).toContain("root.style.setProperty('--sticky-top', isMd || fullscreen ? '0px' : 'var(--topbar-h)')");
    expect(layout).toContain('data-app-topbar');
    expect(css).toContain('--sticky-top: var(--topbar-h)');
    expect(css).toMatch(/html\s*\{[^}]*scroll-padding-top:\s*var\(--sticky-top\)/);
  });
  it('không cố định số px cho vị trí dính', () => {
    expect(region).not.toMatch(/top-\[\d+px\]/);
  });
});

describe('AC-LAY-06.8: bảng lấp phần màn hình còn lại, một thanh cuộn dọc, cuộn ngang và ô giao', () => {
  it('từ 768px khung app cao bằng màn hình (md:h-dvh), trang cuộn trong <main> (md:overflow-y-auto, md:min-h-0); dưới 768px cuộn theo trang', () => {
    expect(layout).toContain('flex min-h-screen md:h-dvh md:overflow-hidden');
    expect(layout).toMatch(/<main className="[^"]*md:min-h-0 md:overflow-y-auto[^"]*" data-app-scroll>/);
    expect(layout).toContain('flex-col md:min-h-0" data-fullscreen'); // D2: không còn bg-page-glow
  });
  it('khung bảng fill: flex-1, thấp nhất 22,5rem (md:min-h-90), trần dự phòng theo dvh; overflow-auto từ 768px, chỉ overflow-x-auto dưới 768px', () => {
    expect(frame).toContain('md:min-h-90 md:flex-1');
    expect(frame).toContain('md:max-h-[max(22.5rem,calc(100dvh-10rem))]');
    expect(frame).toContain('overflow-x-auto md:overflow-auto');
  });
  it('contain:size để bảng dài không đẩy chiều cao tối thiểu của cả chuỗi flex (nếu không, trang cuộn thay vì khung bảng); relative để văn bản sr-only trong ô bảng không kéo dài vùng cuộn', () => {
    expect(frame).toContain('md:[contain:size]');
    expect(frame).toContain('relative overflow-x-auto');
    expect(layout).toContain('lg:px-6 relative');
  });
  it('Kế hoạch giao (lưới bảng) dùng cùng cách: table-fill + flex-1 + min-h-90, tiêu đề sticky top-0 sẵn có', () => {
    const dp = strip(read('delivery-plans/DeliveryPlanPage.tsx'));
    expect(dp).toContain('table-fill relative max-h-[75vh] overflow-x-auto overflow-y-auto md:min-h-90');
    expect(dp).toContain('md:flex-1 md:[contain:size]');
  });
  it('css: mọi khối bao ngoài .table-fill thành cột flex flex-1 từ 768px (chiều cao tính bằng CSS, không đo bằng JS); DataTable đánh dấu table-fill', () => {
    expect(css).toMatch(/@media \(min-width: 768px\) \{\s*\.page-enter :is\(div, section, article, form\):has\(\.table-fill\)/);
    expect(css).toContain('flex: 1 1 0%');
    expect(table).toContain('table-fill flex flex-col md:flex-1');
  });
  it('thanh phân trang không co (shrink-0) nên luôn ở đáy, nhìn thấy khi bảng cuộn', () => {
    expect(table).toContain('flex shrink-0 flex-wrap items-center justify-between');
  });
  it('ô tiêu đề thường dính nhờ css (DataTable không còn relative z-20); ô tiêu đề ghim z-25 > ô tiêu đề thường z-20 > ô ghim thân z-10', () => {
    // Từ UI-5 (AC-POS-01.81) nền đầu bảng chọn theo `neutralHead`; cả hai đều là token đặc.
    expect(table).toContain("const headBg = props.neutralHead ? 'bg-surface-muted' : 'bg-primary-tint';");
    expect(table).toContain("head ? `${headBg} ` : ''");
    expect(table).not.toContain('relative z-20');
    expect(table).toContain("head ? `z-25 ${headBg}` : 'z-10 bg-inherit'");
  });
});

describe('AC-LAY-06.9: nền đặc, bóng, ngưỡng 40%', () => {
  it('nền bg-page, ResizeObserver + canPinRegion cho phần đầu; bóng nhẹ dưới tiêu đề cột', () => {
    expect(region).toContain('bg-page');
    expect(region).toContain('new ResizeObserver(');
    expect(region).toContain('canPinRegion(');
    expect(css).toMatch(/\[data-table-frame\] thead th \{\s*box-shadow: var\(--shadow-stuck\)/);
  });
  it('chỉ dùng token màu (không mã màu thô)', () => {
    for (const src of [region, frame, jump, css.slice(css.indexOf('[data-table-frame]'))]) expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl\(/);
  });
});

describe('AC-LAY-06.10 → .11: nút nổi về đầu / cuối', () => {
  it('gắn MỘT lần trong AppLayout, dùng ArrowUp/ArrowDown của lucide, aria-label từ t.layout.scrollJump', () => {
    expect(layout.match(/<ScrollJumpButtons \/>/g)).toHaveLength(1);
    expect(jump).toContain("from 'lucide-react'");
    expect(jump).toContain('ArrowUp');
    expect(jump).toContain('ArrowDown');
    expect(jump).toContain('aria-label={t.layout.scrollJump.top}');
    expect(jump).toContain('aria-label={t.layout.scrollJump.bottom}');
  });
  it('i18n VI/EN có nhãn', () => {
    const msg = read('i18n/messages/layout.ts');
    expect(msg).toContain("top: 'Về đầu trang'");
    expect(msg).toContain("bottom: 'Về cuối trang'");
    expect(msg).toContain("top: 'Back to top'");
    expect(msg).toContain("bottom: 'Jump to bottom'");
  });
  it('mờ 0,35, rõ khi rê/focus, cuộn mượt trừ prefers-reduced-motion, không tự lấy focus, dưới hộp thoại (z-30 < z-50)', () => {
    expect(jump).toContain('opacity-35');
    expect(jump).toContain('opacity-100');
    expect(jump).toContain('prefers-reduced-motion: reduce');
    expect(jump).toContain("reduce ? 'auto' : 'smooth'");
    expect(jump).not.toMatch(/autoFocus|\.focus\(/);
    expect(jump).toContain('z-30');
    expect(jump).toContain('JUMP_IDLE_MS');
    expect(jump).toContain('max-md:size-10');
    expect(jump).toContain('size-9');
  });
  it('cuộn đúng vùng: <main data-app-scroll> từ 768px, khung bảng khi trang vừa màn hình, cửa sổ dưới 768px; hàm thuần quyết định hiện/ẩn và đích', () => {
    expect(jump).toContain("querySelector<HTMLElement>('[data-app-scroll]')");
    expect(jump).toContain('[data-app-scroll] [data-table-frame]');
    expect(jump).toContain('pickScrollTarget(');
    expect(jump).toContain('jumpState(target.top, target.height, target.client)');
    expect(jump).toContain('jumpTarget(direction, target.height, target.client)');
    expect(jump).toContain('capture: true'); // scroll không nổi bọt: bắt ở giai đoạn capture để nghe cả khung nội dung và khung bảng
  });
});

describe('AC-LAY-06.7: bảng viết tay ngoài DataTable cũng dính tiêu đề', () => {
  it('Phân quyền, Lịch sử/Kết quả nạp (DailySetTab), Dữ liệu gốc (MasterDataTab), chi tiết điều chuyển dùng StickyTableFrame (khung có trần chiều cao, tiêu đề dính CSS)', () => {
    for (const f of ['roles/RolesPage.tsx', 'imports/DailySetTab.tsx', 'imports/MasterDataTab.tsx', 'transfers/TransferDetailPage.tsx']) {
      const src = strip(read(f));
      expect(src, f).toContain('<StickyTableFrame');
      expect(src, f).toContain("/StickyTableFrame';");
    }
    expect(frame).toContain('md:max-h-[max(22.5rem,calc(100dvh-14rem))]');
  });
  it('Kế hoạch giao: thanh lọc dính đọc --sticky-top (= 0 từ 768px); bảng có khung cuộn riêng nên giữ tiêu đề dính riêng bằng CSS', () => {
    expect(read('delivery-plans/DeliveryPlanPage.tsx')).toContain('md:top-(--sticky-top)');
  });
});
