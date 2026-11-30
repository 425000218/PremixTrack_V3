// Ba tab của màn Đề nghị mua theo thứ tự quy trình, có số bước (AC-SUP-07.31 → .33). Logic ở client/src/purchase-requests/purchaseTabs.ts.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = resolve(__dirname, '../../../client/src');
const read = (p: string) => readFileSync(join(clientSrc, p), 'utf8').replace(/\r\n/g, '\n');
interface TabsModule {
  PURCHASE_TABS: readonly string[];
  DEFAULT_PURCHASE_TAB: string;
  purchaseTabStep(tab: string): number;
  visiblePurchaseTabs(canNeedView: boolean): string[];
  activePurchaseTab(param: string | null, visible: readonly string[]): string;
  purchaseTabParams(tab: string): Record<string, string>;
}
const load = async () => (await import(pathToFileURL(join(clientSrc, 'purchase-requests/purchaseTabs.ts')).href)) as TabsModule;

describe('AC-SUP-07.31: thứ tự theo quy trình, có số bước', () => {
  it('AC-SUP-07.31: ① Danh sách cần mua, ② Gợi ý, ③ Danh sách đề nghị', async () => {
    const m = await load();
    expect(m.visiblePurchaseTabs(true)).toEqual(['needs', 'suggestions', 'list']);
    expect(m.visiblePurchaseTabs(true).map((t) => m.purchaseTabStep(t))).toEqual([1, 2, 3]);
  });

  it('AC-SUP-07.31: thiếu purchase-need.view → còn ② và ③, số không đánh lại', async () => {
    const m = await load();
    expect(m.visiblePurchaseTabs(false)).toEqual(['suggestions', 'list']);
    expect(m.visiblePurchaseTabs(false).map((t) => m.purchaseTabStep(t))).toEqual([2, 3]);
  });

  it('AC-SUP-07.31: trang dùng thứ tự này; số là huy hiệu ẩn với trình đọc, tên đọc "Bước n: …" có VI và EN', () => {
    const page = read('purchase-requests/PurchaseRequestsPage.tsx');
    expect(page).toContain('tabs={tabs.map((k) => ({');
    expect(page).toContain('ariaLabel: p.tabStep(purchaseTabStep(k), p.tabs[k]),');
    expect(page).toMatch(/<span aria-hidden="true"[^>]*>\s*\{purchaseTabStep\(k\)\}/);
    expect(read('ui/Tabs.tsx')).toContain('aria-label={tab.ariaLabel}');
    const msg = read('i18n/messages/purchaseRequests.ts');
    expect(msg).toContain('tabStep: (step: number, name: string) => `Bước ${step}: ${name}`');
    expect(msg).toContain('tabStep: (step: number, name: string) => `Step ${step}: ${name}`');
  });
});

describe('AC-SUP-07.32: tab mặc định và ?tab= giữ như cũ', () => {
  it('AC-SUP-07.32: không có ?tab= hoặc giá trị lạ → Gợi ý (tab giữa)', async () => {
    const m = await load();
    expect(m.DEFAULT_PURCHASE_TAB).toBe('suggestions');
    for (const p of [null, '', 'abc', 'requests', '1']) expect(m.activePurchaseTab(p, m.visiblePurchaseTabs(true)), String(p)).toBe('suggestions');
  });

  it('AC-SUP-07.32: needs, list, suggestions mở đúng tab; needs khi thiếu quyền → Gợi ý', async () => {
    const m = await load();
    for (const p of ['needs', 'list', 'suggestions']) expect(m.activePurchaseTab(p, m.visiblePurchaseTabs(true))).toBe(p);
    expect(m.activePurchaseTab('needs', m.visiblePurchaseTabs(false))).toBe('suggestions');
    expect(m.activePurchaseTab('list', m.visiblePurchaseTabs(false))).toBe('list');
  });

  it('AC-SUP-07.32: chọn Gợi ý thì URL không có ?tab=; tab khác ghi giá trị cũ; menu vẫn trỏ /purchase-requests', async () => {
    const m = await load();
    expect(m.purchaseTabParams('suggestions')).toEqual({});
    expect(m.purchaseTabParams('needs')).toEqual({ tab: 'needs' });
    expect(m.purchaseTabParams('list')).toEqual({ tab: 'list' });
    expect(read('layout/menu.ts')).toContain("to: '/purchase-requests', label: 'purchaseRequests'");
  });
});

describe('AC-SUP-07.33: dải tab ở màn hẹp', () => {
  it('AC-SUP-07.33: khung tab xuống dòng, không rộng hơn vùng chứa, vùng chạm 40 px', () => {
    const tabs = read('ui/Tabs.tsx');
    expect(tabs).toContain('max-w-full flex-wrap');
    expect(tabs).toContain('max-md:min-h-10');
  });
});
