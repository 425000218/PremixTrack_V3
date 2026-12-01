// Dải thẻ đếm đầu màn Vị thế không còn bị chật ở 1280 px (AC-POS-01.82; chủ dự án duyệt 01/12/2026).
// Kiểm tĩnh trên mã nguồn (CI server không cài thư viện client). Số đo trình duyệt (chiều cao thẻ, số dòng nhãn, cuộn ngang) ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const client = path.resolve(__dirname, '../../../client/src');
const strip = readFileSync(path.join(client, 'ui/LevelStrip.tsx'), 'utf8').replace(/\r\n/g, '\n');
const constant = (name: string) => {
  const found = strip.match(new RegExp(`const ${name} =\\s*'([^']*)'`));
  expect(found, name).not.toBeNull();
  return found![1].split(' ');
};

describe('AC-POS-01.82: mỗi nhãn, mỗi số một dòng; thẻ cùng cao', () => {
  it('nhãn mức, nhãn thẻ số liệu và số đều không xuống dòng, không bị cắt (…)', () => {
    expect(strip).toMatch(/inline-flex items-center gap-1\.5 whitespace-nowrap rounded-chip [^`]*\$\{LEVEL_TILE\[level\]\}/);
    expect(strip).toContain('<span className="whitespace-nowrap text-xs leading-5 text-fg-muted">{label}</span>');
    expect(constant('VALUE')).toContain('whitespace-nowrap');
    expect(strip.match(/className=\{VALUE\}/g), 'số của thẻ mức và của thẻ số liệu').toHaveLength(2);
    expect(strip).not.toMatch(/truncate|line-clamp/);
  });

  it('hẹp thì nhãn trên số dưới, từ 1400 px cùng một hàng; số đang tải giữ nguyên chiều cao dòng', () => {
    const tile = strip.match(/const TILE =\s*'([^']*)'/)![1].split(' ');
    expect(tile).toEqual(expect.arrayContaining(['flex-col', '@min-[1400px]:flex-row', '@min-[1400px]:justify-between']));
    expect(constant('VALUE')).toEqual(expect.arrayContaining(['min-h-6', '@min-[1400px]:min-h-7']));
  });

  it('số cột theo bề rộng của chính dải: 2 / 3 / 4 cột, từ 940 px bảy cột rộng theo nội dung mà không đẩy trang cuộn ngang', () => {
    expect(strip).toContain('<div className="@container">');
    expect(constant('GRID')).toEqual(
      expect.arrayContaining(['grid-cols-2', '@min-[480px]:grid-cols-3', '@min-[640px]:grid-cols-4', '@min-[940px]:grid-cols-[repeat(7,minmax(0,auto))]']),
    );
  });

  it('thẻ nhịp chuẩn (thẻ cuối) lấp phần trống của hàng cuối: 6 thẻ trước nó chia hết cho 2 và 3, ở 4 cột còn thừa 2 ô', () => {
    expect(constant('LAST_TILE_SPAN')).toEqual(['col-span-2', '@min-[480px]:col-span-3', '@min-[640px]:col-span-2', '@min-[940px]:col-span-1']);
    expect(strip).toContain('<div data-strip-stat className={`${TILE} ${LAST_TILE_SPAN}`}');
  });

  it('thẻ bấm được vẫn là nút, vùng chạm ≥ 40 px dưới 768 px', () => {
    expect(strip).toContain('max-md:min-h-10');
    expect(strip).toMatch(/<button key=\{level\} type="button" data-level-tile=\{level\} aria-pressed=\{pressed\}/);
    expect(strip).toMatch(/<button type="button" data-strip-toggle aria-pressed=\{pressed\}/);
  });
});
