// Thứ tự lớp (z-index) của giao diện: hộp thoại và panel luôn nằm trên phần tử dính (AC-ALL-07.17).
// Thang chốt (đọc từ bảng z-* ở mô tả PR): sticky nội dung ≤ z-30 · popover/menu nổi z-40 · thanh bên mobile và Drawer z-50 · Dialog z-[60]
// (hộp xác nhận mở từ panel, ví dụ ChangeNeedDialog trong NeedListTab, phải nằm trên Drawer không phụ thuộc thứ tự DOM).
// Không có bộ chạy test riêng ở client, nên kiểm bằng đọc mã (như layoutTopbar.test.ts). Trình duyệt thật: xem mô tả PR.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const STICKY_CEILING = 30;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(name) ? [full] : [];
  });
}

const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');
// Bỏ dòng chú thích để chữ "sticky" hay "z-20" trong comment không bị tính là lớp thật.
const codeLines = (text: string) => text.split('\n').filter((l) => !/^\s*(\/\/|\/\*|\*)/.test(l));
// Token z-index Tailwind: z-30, md:z-30, z-[60]. Không khớp `-z-…` hay tên dài như `fz-…`.
const Z_TOKEN = /(?<![\w-])z-(?:\[(\d+)\]|(\d+))(?![\w-])/g;
const zValues = (line: string): number[] => [...line.matchAll(Z_TOKEN)].map((m) => Number(m[1] ?? m[2]));
const rel = (file: string) => path.relative(clientSrc, file).split(path.sep).join('/');

// Mọi dòng sticky trong client/src (một lớp class mỗi dòng ở các file hiện có).
const stickyLines = sourceFiles(clientSrc).flatMap((file) =>
  codeLines(readFileSync(file, 'utf8').replace(/\r\n/g, '\n'))
    .filter((l) => /\bsticky\b/.test(l))
    .map((l) => ({ file: rel(file), line: l.trim(), z: zValues(l) })),
);
// Thanh trên (AppLayout) là tầng menu nổi z-40, không tính vào "sticky nội dung" (xem AC-LAY-05.1).
const stickyMax = Math.max(...stickyLines.filter((s) => s.file !== 'layout/AppLayout.tsx').flatMap((s) => s.z));

// Z của lớp phủ: dòng `fixed inset-0 z-…` đầu tiên trong file.
function overlayZ(file: string): number {
  const line = codeLines(read(file)).find((l) => /fixed inset-0 z-/.test(l));
  expect(line, `${file} thiếu lớp phủ fixed inset-0 z-…`).toBeDefined();
  return zValues(line!)[0];
}

describe('AC-ALL-07.17: thang z-index, hộp thoại và panel nằm trên phần tử dính', () => {
  it('AC-ALL-07.17.1: phần tử sticky (bảng, lưới, thanh lọc, tiêu đề) đều ≤ z-30 và có ít nhất vài phần tử được quét', () => {
    expect(stickyLines.length).toBeGreaterThan(5);
    // Ngoại lệ duy nhất: thanh trên z-40 (tầng menu nổi, xem AC-LAY-05.1), kiểm riêng bên dưới.
    expect(stickyLines.filter((s) => s.file !== 'layout/AppLayout.tsx' && s.z.some((z) => z > STICKY_CEILING))).toEqual([]);
  });

  it('AC-ALL-07.17.2: Dialog nằm trên mọi phần tử sticky và không còn z-20', () => {
    const dialogZ = overlayZ('ui/Dialog.tsx');
    expect(dialogZ).toBeGreaterThan(stickyMax);
    expect(dialogZ).not.toBe(20);
  });

  it('AC-ALL-07.17.3: Drawer nằm trên sticky, dưới Dialog (hộp xác nhận mở từ panel vẫn ở trên)', () => {
    const drawerZ = overlayZ('ui/Drawer.tsx');
    expect(drawerZ).toBeGreaterThan(stickyMax);
    expect(drawerZ).not.toBe(20);
    expect(overlayZ('ui/Dialog.tsx')).toBeGreaterThan(drawerZ);
  });

  it('AC-ALL-07.17.4: popover và menu nổi (người dùng, ⋯ ở Nhập liệu, chọn cột) đều z-40: trên sticky, dưới Drawer', () => {
    const drawerZ = overlayZ('ui/Drawer.tsx');
    for (const file of ['layout/UserMenu.tsx', 'imports/RowMenu.tsx', 'ui/columns/ColumnPicker.tsx']) {
      const z = codeLines(read(file)).flatMap(zValues);
      expect(z, file).toEqual([40]);
      expect(40, file).toBeGreaterThan(stickyMax);
      expect(40, file).toBeLessThan(drawerZ);
    }
  });

  it('AC-ALL-07.17.5: thanh bên mobile (ngăn kéo menu) không thấp hơn Drawer và trên sticky', () => {
    const sidebarZ = codeLines(read('layout/Sidebar.tsx')).find((l) => /fixed inset-0 z-/.test(l));
    expect(sidebarZ).toBeDefined();
    const z = zValues(sidebarZ!)[0];
    expect(z).toBeGreaterThanOrEqual(overlayZ('ui/Drawer.tsx'));
    expect(z).toBeGreaterThan(stickyMax);
  });

  it('AC-ALL-07.17.6: thanh lọc dính của Kế hoạch giao giữ z-30 (không hạ để nhường hộp thoại)', () => {
    const filter = codeLines(read('delivery-plans/DeliveryPlanPage.tsx')).find((l) => /z-30 md:sticky md:top-\(--sticky-top\)/.test(l));
    expect(filter).toBeDefined();
  });
});

describe('AC-LAY-05.4: hộp thoại và ngăn kéo mở trong trang nằm trên thanh trên', () => {
  // Hộp thoại, ngăn kéo vẽ bên trong khung `.page-enter`, thanh trên là anh em ngoài khung. Hiệu ứng opacity giữ lại sau khi chạy (fill `both`/`forwards`)
  // biến khung thành stacking context, z-50/z-60 bên trong không còn so được với z-40 của thanh trên.
  const css = read('index.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]*\.page-enter(?![\w-])[^{}]*)\{([^{}]*)\}/g)];
  const animations = rules.flatMap((r) => [...r[2].matchAll(/(?<![\w-])animation(?:-fill-mode)?\s*:\s*([^;]+)/g)].map((m) => m[1]));

  it('AC-LAY-05.4: khung trang vẫn có hiệu ứng hiện dần, và không quy tắc `.page-enter` nào dùng fill-mode both/forwards', () => {
    expect(animations.join(' ')).toMatch(/\bpage-in\b/);
    expect(animations.filter((a) => /\b(both|forwards)\b/.test(a))).toEqual([]);
  });

  it('AC-LAY-05.4: quy tắc `.page-enter` không đặt thuộc tính nào khác tạo stacking context', () => {
    const bad = /(?<![\w-])(transform|translate|scale|rotate|filter|backdrop-filter|opacity|will-change|isolation|z-index|contain|mix-blend-mode|perspective|clip-path|mask)\s*:/;
    expect(rules.map((r) => r[2]).filter((body) => bad.test(body))).toEqual([]);
  });
});

describe('AC-LAY-05: thanh trên đứng yên khi cuộn', () => {
  const header = codeLines(read('layout/AppLayout.tsx')).find((l) => /<header\b/.test(l));

  it('AC-LAY-05.1: thanh trên sticky top-0, nền đặc theo token, viền dưới, cao bằng biến chung, z-40 (trên sticky nội dung, dưới Drawer z-50)', () => {
    expect(header).toBeDefined();
    expect(header).toMatch(/\bsticky\b/);
    expect(header).toMatch(/\btop-0\b/);
    expect(header).toMatch(/\bbg-surface\b/);
    expect(header).not.toMatch(/bg-(transparent|surface\/)/);
    expect(header).toMatch(/\bborder-b\b/);
    expect(header).toMatch(/\bh-\(--topbar-h\)/);
    const z = zValues(header!);
    expect(z).toEqual([40]);
    expect(z[0]).toBeGreaterThan(stickyMax);
    expect(z[0]).toBeLessThan(overlayZ('ui/Drawer.tsx'));
  });

  it('AC-LAY-05.2: chiều cao thanh trên khai báo MỘT lần ở index.css (52px) kèm scroll-padding-top của html', () => {
    const css = read('index.css');
    expect(css.match(/--topbar-h:\s*52px/g)).toHaveLength(1);
    // scroll-padding-top của html đọc --sticky-top (mặc định = --topbar-h, 0 khi toàn màn hình): trình duyệt tính scroll-padding vào vị trí sticky.
    expect(css).toMatch(/--sticky-top:\s*var\(--topbar-h\)/);
    expect(css).toMatch(/html\s*\{[^}]*scroll-padding-top:\s*var\(--sticky-top\)/);
  });

  it('AC-LAY-05.3: phần tử dính cấp trang (không nằm trong khung cuộn riêng) có top đọc biến chung, không top-0 cứng', () => {
    const filter = codeLines(read('delivery-plans/DeliveryPlanPage.tsx')).find((l) => /md:sticky/.test(l) && /md:top-/.test(l));
    expect(filter).toMatch(/md:top-\(--sticky-top\)/); // --sticky-top = --topbar-h, và 0 khi toàn màn hình (không có thanh trên)
    // Mọi `top-0` dính còn lại phải nằm trong khung cuộn riêng (bảng, lưới, hộp thoại) hoặc chính thanh trên / thanh bên.
    const topZero = stickyLines.filter((s) => /(?<![\w-])(?:md:)?top-0\b/.test(s.line)).map((s) => s.file);
    const allowed = new Set([
      'layout/AppLayout.tsx',
      'layout/Sidebar.tsx',
      'delivery-plans/DeliveryPlanPage.tsx', // đầu lưới trong vùng cuộn riêng max-h-[75vh]
      'purchase-requests/ConfirmCreateDialog.tsx', // trong hộp thoại
      'position/ProjectionSection.tsx', // trong vùng max-h-96 overflow-auto
      'dashboard/UrgentPairsCard.tsx', // đầu bảng "Cặp cần xử lý ngay" dính trong vùng cuộn riêng overflow-y-auto của thẻ (UI-2)
      'position/PositionDetailBody.tsx', // thanh nhảy mục dính đầu vùng cuộn của khung trượt (AC-POS-01.28)
    ]);
    expect(topZero.filter((f) => !allowed.has(f))).toEqual([]);
  });
});
