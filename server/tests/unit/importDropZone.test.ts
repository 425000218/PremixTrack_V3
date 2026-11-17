// B1 (AC-SUP-04.5 → .7): kéo thả file vào vùng nạp. Dự án không có môi trường React riêng nên: logic thuần import thẳng từ client/src,
// phần React kiểm bằng quét mã nguồn (thông lệ importFileViewerUi.test.ts); chạy thật trên trình duyệt ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { en, vi } from '../../../client/src/i18n/messages/imports.js';
import { classifyDrop, hasFiles, MAX_DROP_BYTES } from '../../../client/src/imports/dropLogic.js';

const client = path.resolve(__dirname, '../../../client/src');
const src = (file: string) => readFileSync(path.join(client, file), 'utf8');
const f = (name: string, size = 100) => ({ name, size });

describe('AC-SUP-04.5: file thả được nhận như file chọn bằng nút', () => {
  it('AC-SUP-04.5: bộ 5 file: nhiều file .xlsx hợp lệ đều được nhận, đúng thứ tự', () => {
    const files = [f('On Hand (Cut off 06h 171126).xlsx'), f('PO receipt 161126-161126.xlsx'), f('x.XLSX')];
    const v = classifyDrop(files, true);
    expect(v.accepted).toEqual(files);
    expect(v.rejected).toEqual([]);
  });

  it('AC-SUP-04.5: ô một file nhận đúng một file', () => {
    const v = classifyDrop([f('Master Data.xlsx')], false);
    expect(v.accepted).toHaveLength(1);
    expect(v.rejected).toEqual([]);
  });

  it('AC-SUP-04.5: ô một file mà thả nhiều file → từ chối cả lượt, không lấy file đầu ngầm', () => {
    const v = classifyDrop([f('a.xlsx'), f('b.xlsx')], false);
    expect(v.accepted).toEqual([]);
    expect(v.rejected).toEqual([
      { name: 'a.xlsx', reason: 'tooMany' },
      { name: 'b.xlsx', reason: 'tooMany' },
    ]);
  });

  it('AC-SUP-04.5: 3 tab dùng DropZone, đi qua đúng hàm nhận file của nút chọn file, không gọi API riêng', () => {
    for (const tab of ['MasterDataTab.tsx', 'ForecastTab.tsx', 'DailySetTab.tsx']) {
      const code = src(`imports/${tab}`);
      expect(code, tab).toContain('<DropZone');
      expect(code, tab).toContain('onFiles={onDropFiles}');
      expect(code, tab).toContain('disabled={busy !== null}');
    }
    expect(src('imports/DailySetTab.tsx')).toContain('<DropZone multiple ');
    expect(src('imports/MasterDataTab.tsx')).toContain('<DropZone multiple={false}');
    expect(src('imports/ForecastTab.tsx')).toContain('<DropZone multiple={false}');
    const zone = src('imports/DropZone.tsx');
    expect(zone).not.toMatch(/fetch\(|axios|importsApi/); // thả file không có đường gọi riêng
    expect(zone).not.toMatch(/from '(?!\.|react)/); // chỉ HTML5 gốc + module trong dự án, không thêm thư viện
  });
});

describe('AC-SUP-04.6: trạng thái vùng thả', () => {
  it('AC-SUP-04.6: chỉ coi là kéo file khi lượt kéo mang "Files" (bỏ qua kéo chữ)', () => {
    expect(hasFiles(['text/plain', 'Files'])).toBe(true);
    expect(hasFiles(['text/plain'])).toBe(false);
    expect(hasFiles(undefined)).toBe(false);
  });

  it('AC-SUP-04.6: vùng có trạng thái kéo qua, chặn trình duyệt mở file khi thả trượt, báo khi đang bận, màu qua token', () => {
    const zone = src('imports/DropZone.tsx');
    for (const ev of ['onDragEnter', 'onDragLeave', 'onDragOver', 'onDrop']) expect(zone).toContain(ev);
    expect(zone).toContain("data-dropzone={over ? 'active' : 'idle'}");
    expect(zone).toContain("window.addEventListener('drop'");
    expect(zone).toContain('setBusyNote(true)');
    expect(zone).not.toMatch(/#[0-9a-fA-F]{3,6}\b|\b(?:bg|text|border)-(?:red|blue|gray|slate|white|black)/); // token màu, không màu cứng
  });

  it('AC-SUP-04.6: VI và EN cùng đủ khóa chữ của vùng thả', () => {
    expect(Object.keys(en.common.drop).sort()).toEqual(Object.keys(vi.common.drop).sort());
    expect(vi.common.drop.notXlsx('a.txt')).toContain('a.txt');
    expect(en.common.drop.tooLarge('big.xlsx')).toContain('big.xlsx');
  });
});

describe('AC-SUP-04.7: file sai bị báo sớm, file đúng cùng lượt vẫn nhận', () => {
  it('AC-SUP-04.7: không phải .xlsx (kể cả thư mục không có đuôi, .xls, .xlsx.exe) → notXlsx', () => {
    const v = classifyDrop([f('a.xls'), f('thu-muc', 0), f('virus.xlsx.exe'), f('ok.xlsx')], true);
    expect(v.accepted.map((x) => x.name)).toEqual(['ok.xlsx']);
    expect(v.rejected).toEqual([
      { name: 'a.xls', reason: 'notXlsx' },
      { name: 'thu-muc', reason: 'notXlsx' },
      { name: 'virus.xlsx.exe', reason: 'notXlsx' },
    ]);
  });

  it('AC-SUP-04.7: > 20 MB → tooLarge, đúng 20 MB vẫn nhận; rỗng → empty', () => {
    const v = classifyDrop([f('vua.xlsx', MAX_DROP_BYTES), f('lon.xlsx', MAX_DROP_BYTES + 1), f('rong.xlsx', 0)], true);
    expect(v.accepted.map((x) => x.name)).toEqual(['vua.xlsx']);
    expect(v.rejected).toEqual([
      { name: 'lon.xlsx', reason: 'tooLarge' },
      { name: 'rong.xlsx', reason: 'empty' },
    ]);
  });
});
