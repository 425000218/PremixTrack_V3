// Hộp xác nhận trước khi tạo đề nghị mua (AC-SUP-07.5, AC-SUP-07.6): tóm tắt đúng số dòng, tổng kg, nhóm theo nhà máy và NCC;
// API tạo chỉ nằm sau nút "Xác nhận tạo". client/src/purchase-requests/createSummary.ts là hàm thuần nên chạy được ở đây
// (client chưa có bộ chạy test riêng, nên phần nối nút kiểm bằng đọc mã nguồn). Đáp án tính tay ghi cạnh từng ca.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface SummaryLine {
  factoryCode: string;
  materialCode: string;
  materialName: string;
  qtyKg: number;
  supplierName: string | null;
}
interface Group {
  key: string | null;
  lineCount: number;
  totalKg: number;
}
interface Mod {
  summarizeCreate(lines: SummaryLine[]): { lineCount: number; totalKg: number; byFactory: Group[]; bySupplier: Group[] };
}
const dir = path.resolve(__dirname, '../../../client/src/purchase-requests');
const { summarizeCreate } = (await import(/* @vite-ignore */ pathToFileURL(path.join(dir, 'createSummary.ts')).href)) as Mod;
// Chuẩn hóa CRLF → LF: git trên Windows có thể trả về \r\n, khi đó regex theo "\n" ở ca 07.6 không khớp.
const src = (f: string) => fs.readFileSync(path.join(dir, f), 'utf8').replace(/\r\n/g, '\n');

const L = (factoryCode: string, materialCode: string, qtyKg: number, supplierName: string | null): SummaryLine => ({ factoryCode, materialCode, materialName: `Tên ${materialCode}`, qtyKg, supplierName });

describe('AC-SUP-07.5: tóm tắt trước khi tạo đề nghị', () => {
  it('3 dòng: 1.000 + 250 + 800 = 2.050 kg; nhóm theo nhà máy và NCC', () => {
    const s = summarizeCreate([L('HG', 'A', 1000, 'NCC B'), L('HG', 'B', 250, 'NCC A'), L('TN', 'C', 800, 'NCC B')]);
    expect(s.lineCount).toBe(3);
    expect(s.totalKg).toBe(2050);
    expect(s.byFactory).toEqual([
      { key: 'HG', lineCount: 2, totalKg: 1250 },
      { key: 'TN', lineCount: 1, totalKg: 800 },
    ]);
    expect(s.bySupplier).toEqual([
      { key: 'NCC A', lineCount: 1, totalKg: 250 },
      { key: 'NCC B', lineCount: 2, totalKg: 1800 },
    ]);
  });

  it('dòng chưa chọn NCC gom vào nhóm null và xếp cuối', () => {
    const s = summarizeCreate([L('HG', 'A', 100, null), L('HG', 'B', 50, 'NCC A')]);
    expect(s.bySupplier).toEqual([
      { key: 'NCC A', lineCount: 1, totalKg: 50 },
      { key: null, lineCount: 1, totalKg: 100 },
    ]);
  });

  it('không có dòng → 0 dòng, 0 kg, không nhóm', () => {
    expect(summarizeCreate([])).toEqual({ lineCount: 0, totalKg: 0, byFactory: [], bySupplier: [] });
  });
});

describe('AC-SUP-07.6: chỉ gọi API khi bấm "Xác nhận tạo"', () => {
  const tab = src('SuggestionsTab.tsx');
  const dlg = src('ConfirmCreateDialog.tsx');

  it('nút "Tạo đề nghị" chỉ mở hộp xác nhận, không gọi createRequests', () => {
    const open = /function openConfirm\(\) \{[\s\S]*?\n  \}\n/.exec(tab)?.[0] ?? '';
    expect(open).toContain('setConfirming(true)');
    expect(open).not.toContain('createRequests');
    expect(tab).toMatch(/onClick=\{openConfirm\}/);
    expect(tab).not.toMatch(/onClick=\{create\}/);
  });

  it('createRequests chỉ được gọi một chỗ, trong hàm create, nối vào onConfirm của hộp', () => {
    expect(tab.match(/createRequests\(/g)).toHaveLength(1);
    expect(/async function create\(\) \{[\s\S]*?await createRequests\(lines\)/.test(tab)).toBe(true);
    expect(tab).toMatch(/onConfirm=\{create\}/);
    expect(tab).toMatch(/onCancel=\{\(\) => setConfirming\(false\)\}/);
  });

  it('hộp thoại: "Hủy" và đóng hộp gọi onCancel, "Xác nhận tạo" gọi onConfirm, hộp không tự gọi API', () => {
    expect(dlg).toMatch(/<Button onClick=\{onCancel\}/);
    expect(dlg).toMatch(/onClick=\{onConfirm\}/);
    expect(dlg).toMatch(/<Dialog [^>]*onClose=\{busy \? \(\) => undefined : onCancel\}/);
    expect(dlg).not.toContain('createRequests');
  });

  it('thông báo thành công, nút Xuất Excel và lỗi server giữ nguyên (AC-ALL-04.4)', () => {
    expect(tab).toContain('onCreated(created)');
    expect(tab).toContain('heldError(err, (m) => m.purchaseRequests.suggestions.createError)');
    expect(tab).toContain('noneCreated(perLine.join');
  });
});

describe('Danh sách đề nghị: bố cục gọn, không cuộn ngang', () => {
  const list = src('RequestListTab.tsx');
  it('Trạng thái, Số PO, Người tạo, hành động vẫn có; cột phụ gộp hai dòng; vẫn sắp xếp được theo mã, kg, trạng thái, NCC', () => {
    for (const k of ["key: 'status'", 'matchedPoNumber', 'createdByName']) expect(list).toContain(k);
    for (const s of ["sortKey: 'requestCode'", "sortKey: 'requestedQtyKg'", "sortKey: 'status'", "sortKey: 'supplierName'", "sortKey: 'factoryCode'"]) expect(list).toContain(s);
    // 7 cột dữ liệu + chọn + hành động (trước đây 12 cột dữ liệu).
    expect(list.match(/^\s+key: '/gm)?.length ?? 0).toBeLessThanOrEqual(8);
  });
});

// Sửa 30/11/2026, UI-4 (chủ dự án duyệt): nút "Đổi trạng thái" thay bằng chip trạng thái bấm được (AC-SUP-07.34).
describe('Danh sách đề nghị: dòng SENT đổi được trạng thái ngay ở chip', () => {
  const list = src('RequestListTab.tsx');
  it('chip bấm được nằm trong ô Trạng thái (chỉ SENT, cần quyền status), không có cột hành động riêng ở mép phải', () => {
    const cell = /key: 'status',[\s\S]*?key: 'supplierName'/.exec(list)?.[0] ?? '';
    expect(cell).toContain('canChangeRequest(canStatus, r.requestStatus) ? () => setChanging(r) : undefined');
    expect(list).not.toContain("key: 'actions'");
  });
});
