// AC-SUP-08.4 (sửa lỗi "Chi tiết" ở Lịch sử nạp): hàm thuần revealElement import thẳng từ client/src; phần React kiểm bằng quét mã nguồn
// (thông lệ importFileViewerUi.test.ts). Chạy thật trên trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { revealElement } from '../../../client/src/ui/revealLogic.js'; // file thuần: CI server không có thư viện của client (react)

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');

function fakeEl() {
  const calls: string[] = [];
  const el = {
    scrollIntoView: vi.fn((o: ScrollIntoViewOptions) => calls.push(`scroll:${o.behavior}:${o.block}`)),
    focus: vi.fn((o: FocusOptions) => calls.push(`focus:${String(o.preventScroll)}`)),
  };
  return { el: el as unknown as HTMLElement, calls };
}

describe('AC-SUP-08.4: cuộn tới khung chi tiết và focus', () => {
  it('AC-SUP-08.4: cuộn mượt về đầu khung rồi focus (preventScroll để không ngắt cuộn)', () => {
    const { el, calls } = fakeEl();
    revealElement(el, false);
    expect(calls).toEqual(['scroll:smooth:start', 'focus:true']);
  });

  it('AC-SUP-08.4: giảm chuyển động → nhảy thẳng, không cuộn mượt; không có phần tử → không lỗi', () => {
    const { el, calls } = fakeEl();
    revealElement(el, true);
    expect(calls[0]).toBe('scroll:auto:start');
    expect(() => revealElement(null, false)).not.toThrow();
  });
});

describe('AC-SUP-08.4: nối vào HistoryTab (quét mã nguồn)', () => {
  const history = src('imports/HistoryTab.tsx');
  const hook = src('ui/useRevealOnOpen.ts');

  it('AC-SUP-08.4: tiêu đề khung có tabIndex={-1} và nhận ref của hook', () => {
    expect(history).toMatch(/<SectionTitle headingRef=\{headingRef\} tabIndex=\{-1\}>/);
    expect(history).toMatch(/headingRef=\{reveal\.targetRef\}/);
  });

  it('AC-SUP-08.4: cả nút "Chi tiết" và số cảnh báo đều gọi openIssues với chính nút bấm; Đóng trả focus', () => {
    expect(history.match(/onClick=\{\(e\) => openIssues\(r, e\.currentTarget\)\}/g)).toHaveLength(2);
    expect(history).toMatch(/setSelected\(null\);\s*reveal\.restore\(\);/);
    expect(hook).toMatch(/opener\?\.isConnected\) opener\.focus\(\)/);
  });

  it('AC-SUP-08.4: bấm lại khi khung đang mở vẫn cuộn (bộ đếm tick); hook đọc prefers-reduced-motion', () => {
    expect(hook).toMatch(/setTick\(\(n\) => n \+ 1\)/);
    expect(hook).toMatch(/revealElement\(targetRef\.current, prefersReducedMotion\(\)\)/);
    expect(src('ui/revealLogic.ts')).toContain('(prefers-reduced-motion: reduce)');
  });

  it('AC-SUP-08.4: "Xem nội dung" là Dialog (tự quản focus) nên không dùng hook', () => {
    expect(src('imports/ImportFileViewer.tsx')).toContain('<Dialog');
    expect(history).toMatch(/<Button size="sm" onClick=\{\(\) => setViewing\(r\)\}/);
  });
});
