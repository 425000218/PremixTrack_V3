// Q-130, AC-SUP-06.16, AC-SUP-07.11: nhãn NCC ở ô hẹp. Hàm thuần của client/src/ui/supplierNames.ts chạy được ở đây (không nạp React).
// Component SupplierLabel.tsx chỉ gọi hàm này nên phần hiển thị (title, sr-only) đo ở trình duyệt, ghi ở TRUY-VET-AC.md.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

interface NamesModule {
  supplierLabelParts(n: { name: string; shortName?: string | null }): { text: string; title: string | undefined };
  supplierLabelText(n: { name: string; shortName?: string | null }): string;
  supplierWithShort(name: string, shortName?: string | null): string;
}
const file = path.resolve(__dirname, '../../../client/src/ui/supplierNames.ts');
const names = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as NamesModule;

const FULL = 'Công Ty TNHH Hóa Chất Và Thương Mại Việt Nam';

describe('Q-130: nhãn nhà cung cấp', () => {
  it('AC-SUP-06.16: có tên viết tắt → hiện tên viết tắt, title là tên đầy đủ', () => {
    expect(names.supplierLabelParts({ name: FULL, shortName: 'HC Việt Nam' })).toEqual({ text: 'HC Việt Nam', title: FULL });
    expect(names.supplierLabelText({ name: FULL, shortName: 'HC Việt Nam' })).toBe('HC Việt Nam');
  });

  it.each([[null], [undefined], [''], ['   ']])('AC-SUP-06.16: tên viết tắt %j → hiện tên đầy đủ như cũ, không title', (shortName) => {
    expect(names.supplierLabelParts({ name: FULL, shortName })).toEqual({ text: FULL, title: undefined });
    expect(names.supplierLabelText({ name: FULL, shortName })).toBe(FULL);
  });

  it('AC-SUP-06.16: tên viết tắt được cắt khoảng trắng hai đầu', () => {
    expect(names.supplierLabelText({ name: FULL, shortName: '  ABC ' })).toBe('ABC');
  });

  it('AC-SUP-07.11: khung chi tiết hiện tên đầy đủ kèm tên viết tắt trong ngoặc; không có thì chỉ tên đầy đủ', () => {
    expect(names.supplierWithShort(FULL, 'HC VN')).toBe(`${FULL} (HC VN)`);
    expect(names.supplierWithShort(FULL, null)).toBe(FULL);
    expect(names.supplierWithShort(FULL, '  ')).toBe(FULL);
  });
});
