// Cố định phần đầu khi cuộn + nút nổi về đầu/cuối trang (chủ dự án yêu cầu 21/11/2026; AC-LAY-06.7 → .12).
// Phần logic thuần (client/src/ui/stickyLogic.ts, không import React) nạp lúc chạy và kiểm bằng số; phần giao diện đọc mã nguồn dạng văn bản
// (CI server không cài thư viện client). Đo trình duyệt thật (1536×870, 375px, thường/toàn màn hình, sáng/tối): xem mô tả PR.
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
  headOffset(tableTop: number, line: number, tableHeight: number, headHeight: number): number;
  jumpState(scrollTop: number, scrollHeight: number, clientHeight: number): { scrollable: boolean; showUp: boolean; showDown: boolean };
  jumpTarget(direction: 'up' | 'down', scrollHeight: number, clientHeight: number): number;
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

  it('headOffset: bảng còn dưới đường dính → 0; đã vượt → dịch đúng phần vượt; cuối bảng → dừng ở hàng cuối', () => {
    expect(m.headOffset(300, 52, 1000, 40)).toBe(0); // bảng còn cách đường dính 248px
    expect(m.headOffset(52, 52, 1000, 40)).toBe(0); // vừa chạm
    expect(m.headOffset(-100, 52, 1000, 40)).toBe(152);
    expect(m.headOffset(-1000, 212, 1000, 40)).toBe(960); // 1212 > 1000 − 40 → dừng ở cuối bảng
    expect(m.headOffset(0, 52, 30, 40)).toBe(0); // bảng thấp hơn tiêu đề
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
  it('DataTable bọc thanh lọc + beforeTable trong StickyHeaderRegion và bảng trong StickyTableFrame, nối bằng regionRef', () => {
    expect(table).toContain('<StickyHeaderRegion regionRef={regionRef}>');
    expect(table).toMatch(/<StickyHeaderRegion[\s\S]*props\.beforeTable[\s\S]*<\/StickyHeaderRegion>/);
    expect(table).toContain('<StickyTableFrame regionRef={regionRef}');
    expect(table).toContain('</StickyTableFrame>');
  });
  it('vùng dính: sticky dưới --sticky-top, z-30 (dưới thanh trên z-40)', () => {
    expect(region).toContain('sticky top-(--sticky-top) z-30');
  });
  it('AppLayout đặt --sticky-top = --topbar-h (0 khi toàn màn hình), đánh dấu thanh trên để bảng biết đường dính; css có giá trị mặc định', () => {
    expect(layout).toContain("'--sticky-top': fullscreen ? '0px' : 'var(--topbar-h)'");
    expect(layout).toContain('data-app-topbar');
    expect(css).toContain('--sticky-top: var(--topbar-h)');
  });
  it('không cố định số px cho vị trí dính', () => {
    expect(region).not.toMatch(/top-\[\d+px\]/);
  });
});

describe('AC-LAY-06.8: cuộn ngang, ô giao, không vùng cuộn dọc lồng', () => {
  it('khung bảng chỉ overflow-x-auto (không overflow-y/max-h), tiêu đề dịch bằng transform theo window scroll', () => {
    expect(frame).toContain('overflow-x-auto');
    expect(frame).not.toMatch(/overflow-y|max-h-/);
    expect(frame).toContain("window.addEventListener('scroll', update, { passive: true })");
    expect(frame).toContain('translateY(');
    expect(frame).toContain("querySelectorAll<HTMLElement>('th')");
    expect(frame).toContain('headOffset(');
  });
  it('ô tiêu đề thường nằm trên dòng và ô ghim thân (relative z-20 > z-10); ô tiêu đề ghim z-20 nằm trong thead', () => {
    expect(table).toContain("head ? 'relative z-20 bg-primary-tint ' : ''");
    expect(table).toContain("head ? 'z-20 bg-primary-tint' : 'z-10 bg-inherit'");
  });
});

describe('AC-LAY-06.9: nền đặc, bóng khi dính, đo bằng ResizeObserver, ngưỡng 40%', () => {
  it('nền bg-page, bóng khi data-stuck, ResizeObserver + canPinRegion', () => {
    expect(region).toContain('bg-page');
    expect(region).toContain('data-stuck');
    expect(region).toContain('new ResizeObserver(');
    expect(region).toContain('canPinRegion(');
    expect(frame).toContain('new ResizeObserver(');
    expect(css).toMatch(/thead\[data-stuck\] > tr > th \{\s*box-shadow:/);
  });
  it('chỉ dùng token màu (không mã màu thô)', () => {
    for (const src of [region, frame, jump, css.slice(css.indexOf('thead[data-stuck]'))]) expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsl\(/);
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
    expect(jump).toContain("behavior: reduce ? 'auto' : 'smooth'");
    expect(jump).not.toMatch(/autoFocus|\.focus\(/);
    expect(jump).toContain('z-30');
    expect(jump).toContain('JUMP_IDLE_MS');
    expect(jump).toContain('max-md:size-10');
    expect(jump).toContain('size-9');
  });
  it('đọc thông số cuộn của trang và dùng hàm thuần để quyết định hiện/ẩn', () => {
    expect(jump).toContain('jumpState(window.scrollY');
    expect(jump).toContain('jumpTarget(');
  });
});
