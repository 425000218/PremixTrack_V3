// Ô ngày dd/mm/yyyy (AC-ALL-04.9) và thẻ chuyến thụt dưới tên NCC (AC-DEL-03.30, AC-DEL-02.14), chủ dự án yêu cầu 03/12/2026.
// Hàm thuần import trực tiếp; phần giao diện đọc mã nguồn dạng văn bản (CI server không cài thư viện client). Đo trình duyệt thật: mô tả PR.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');

interface DateText {
  isoToDmy(iso: string): string;
  dmyToIso(text: string): string | null;
  isFullDmy(text: string): boolean;
  dateRangeIssue(iso: string, min?: string, max?: string): 'min' | 'max' | null;
}
const d = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'ui/dateText.ts')).href)) as DateText;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? sources(full) : /\.tsx$/.test(name) ? [full] : [];
  });
}

describe('AC-ALL-04.9: đổi dd/mm/yyyy ↔ yyyy-mm-dd', () => {
  it('hiện ISO thành dd/mm/yyyy; rỗng hoặc sai dạng thành rỗng', () => {
    expect(d.isoToDmy('2026-11-30')).toBe('30/11/2026');
    expect(d.isoToDmy('')).toBe('');
    expect(d.isoToDmy('30/11/2026')).toBe('');
  });
  it('đọc chữ gõ: dd/mm/yyyy, d/m/yyyy, ngăn - hoặc ., viết liền 8 số; ngày trước tháng', () => {
    for (const text of ['30/11/2026', '30-11-2026', '30.11.2026', '30112026', ' 30/11/2026 ']) expect(d.dmyToIso(text), text).toBe('2026-11-30');
    expect(d.dmyToIso('1/2/2026')).toBe('2026-02-01');
    expect(d.dmyToIso('29/02/2028')).toBe('2028-02-29'); // năm nhuận
  });
  it('ngày không có thật, thiếu năm, kiểu mm/dd, trộn dấu ngăn → null', () => {
    for (const bad of ['29/02/2026', '31/04/2026', '00/01/2026', '11/30/2026', '30/11/26', '30/11-2026', '2026-11-30', 'abc', '']) {
      expect(d.dmyToIso(bad), bad).toBeNull();
    }
  });
  it('chỉ chữ đủ 10 ký tự mới áp ngay khi đang gõ (năm chưa gõ xong thì chờ)', () => {
    expect(d.isFullDmy('30/11/2026')).toBe(true);
    expect(d.isFullDmy('30/11/202')).toBe(false);
    expect(d.isFullDmy('1/2/2026')).toBe(false);
  });
  it('min, max tính cả hai đầu', () => {
    expect(d.dateRangeIssue('2026-12-03', '2026-12-03', '2026-12-03')).toBeNull();
    expect(d.dateRangeIssue('2026-12-02', '2026-12-03')).toBe('min');
    expect(d.dateRangeIssue('2026-12-04', undefined, '2026-12-03')).toBe('max');
  });
});

describe('AC-ALL-04.9: một ô ngày dùng chung cho cả client', () => {
  const component = read('ui/DateInput.tsx');
  it('ô gốc type="date" chỉ còn trong ui/DateInput.tsx', () => {
    const found = sources(clientSrc)
      .filter((f) => /type=(\{)?["']date["']/.test(readFileSync(f, 'utf8').replace(/^\s*\/\/.*$/gm, '')))
      .map((f) => path.relative(clientSrc, f).replace(/\\/g, '/'));
    expect(found).toEqual(['ui/DateInput.tsx']);
  });
  it('ô chữ + nút lịch có tên; showPicker có dự phòng; ô ẩn không vào Tab, không tham gia gửi form', () => {
    for (const s of ['type="text"', 'placeholder="dd/mm/yyyy"', 'aria-label={msg.pick}', 'native.showPicker()', 'native.click()', 'tabIndex={-1}', 'form="date-input-picker"']) {
      expect(component, s).toContain(s);
    }
  });
  it('Enter và rời ô thì áp; chữ sai → giá trị rỗng như ô gốc; ngoài min/max chặn gửi form', () => {
    expect(component).toContain("if (e.key === 'Enter') commit();");
    expect(component).toContain("emit(iso ?? '')");
    expect(component).toContain('setCustomValidity(problem)');
  });
});

describe('AC-DEL-03.30: tab Tuần thụt thẻ 6px dưới tên NCC, không vạch dọc', () => {
  it('khung thẻ của nhóm: đệm trái 6px; ẩn tiêu đề NCC thì không thụt', () => {
    const week = read('delivery-plans/WeekView.tsx');
    expect(week).toContain("data-supplier-cards className={`flex min-w-0 flex-col gap-1 ${hideSupplier ? '' : 'pl-[6px] pt-1'}`}");
    expect(week).not.toContain('border-l border-primary/35');
    expect(week).toContain('border-l-2 border-primary'); // thanh màu ở đầu tiêu đề NCC giữ nguyên
  });
});

describe('AC-DEL-02.14: ảnh Chụp lịch thụt thẻ như tab Tuần', () => {
  it('thụt 6px chỉ khi ảnh có khối NCC; chữ trong thẻ ngắt theo bề rộng đã thụt', () => {
    const canvas = read('delivery-plans/snapshotCanvas.ts');
    for (const s of ['const INDENT = 6;', 'layout.supplierBlocks ? INDENT : 0', 'const innerW = cardW - 24;', 'const cardX = x + 8 + indent;', 'roundRect(ctx, cardX, y, cardW, h, 6)']) {
      expect(canvas, s).toContain(s);
    }
  });
  it('AC-DEL-02.14: không vẽ vạch dọc dọc theo khối NCC', () => {
    const canvas = read('delivery-plans/snapshotCanvas.ts');
    expect(canvas).not.toContain('ctx.fillRect(x + 8,');
    expect(canvas).not.toContain('ctx.globalAlpha = 0.35');
  });
  it('AC-DEL-02.14: chip, mã, tên, PO neo theo mép thẻ đã thụt (không tràn qua viền trái)', () => {
    const canvas = read('delivery-plans/snapshotCanvas.ts');
    for (const s of [
      'roundRect(ctx, cardX + 8, y + 8, 38, 18, 4)',
      'ctx.fillText(it.factoryCode, cardX + 27, y + 21)',
      'fit(ctx, it.materialCode, cardW - 56 - tonsW - 8), cardX + 52, y + 21)',
      'ctx.fillText(line, cardX + 8,',
      'fit(ctx, it.poNumber ?? labels.noPo, cardW - 16), cardX + 8, y + h - 10)',
    ]) {
      expect(canvas, s).toContain(s);
    }
    expect(canvas).not.toContain('x + 16, y + h - 10');
  });
});
