// AC-POS-01.77 (chủ dự án duyệt phương án A "số 0 mờ", 30/11/2026): kiểu chữ của số 0 trên bảng Vị thế. Hàm thuần ở client, chỉ chọn lớp hiển thị.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8');
type Mod = typeof import('../../../client/src/position/zeroTone');
const z = (await import(/* @vite-ignore */ pathToFileURL(path.join(clientSrc, 'position/zeroTone.ts')).href)) as Mod;

describe('AC-POS-01.77: số 0 mờ, SOH = 0 đỏ đậm', () => {
  it('AC-POS-01.77.1: Đi đường, PO chưa giao, Tồn khóa đúng 0 → mờ nét thường; khác 0 giữ nguyên', () => {
    expect(z.zeroTone('supply', 0)).toBe('font-normal text-fg-muted');
    expect(z.zeroTone('supply', 0.001)).toBe('');
    expect(z.zeroTone('supply', 3000)).toBe('');
  });

  it('AC-POS-01.77.2, AC-POS-01.76: Giao 7 ngày đúng 0 → mờ; khác 0 → chip xanh dương', () => {
    expect(z.zeroTone('delivery7d', 0)).toBe(z.MUTED_ZERO);
    expect(z.zeroTone('delivery7d', 1500)).toBe(z.DELIVERY_PLANNED);
    // AC-POS-01.76 (sửa 30/11/2026): chip xanh dương info, chữ đậm số đều; không primary (lẫn link mã NL), success, warning, danger.
    expect(z.DELIVERY_PLANNED).toContain('rounded-chip border border-info/40 bg-info-soft');
    expect(z.DELIVERY_PLANNED).toContain('font-semibold tabular-nums text-info-soft-fg');
    expect(z.DELIVERY_PLANNED).not.toMatch(/primary|success|warning|danger/);
  });

  it('AC-POS-01.77.3: SOH = 0 → đỏ đậm token danger; SOH khác 0 giữ nguyên', () => {
    expect(z.zeroTone('soh', 0)).toBe('font-bold text-danger');
    expect(z.zeroTone('soh', 5925)).toBe('');
  });

  it('AC-POS-01.77.4: không có dữ liệu (null) → không tô; số 0 không thành "—"', () => {
    for (const k of ['supply', 'delivery7d', 'soh'] as const) expect(z.zeroTone(k, null), k).toBe('');
    const ui = read('position/positionUi.tsx');
    const supply = ui.slice(ui.indexOf('export function SupplyKgCell'));
    expect(supply).toContain("zeroTone('supply', value)");
    expect(supply.slice(0, 300), 'số 0 vẫn đi qua kg(), không đổi thành dấu gạch').not.toContain('dash');
    expect(ui).toContain("<span className={zeroTone('soh', soh) || undefined}>{kgText(fmt, soh)}</span>");
    expect(ui).toContain("if (deliveryKg === 0) return <span className={zeroTone('delivery7d', 0)}>{kg(0)}</span>;");
  });

  it('AC-POS-01.77.5: dòng và hàng tổng Σ cùng quy tắc; token có ở sáng và tối, không mã màu mới', () => {
    const page = read('position/PositionPage.tsx');
    // AC-POS-01.94: dòng của cột Đi đường dùng InTransitCell (bọc SupplyKgCell, thêm dòng phụ TO chờ); số chính và hàng tổng giữ quy tắc cũ.
    expect(page).toContain('render: (r) => <InTransitCell value={r.inTransitKg} pending={r.pendingTransfer} />, summary: S ? <SupplyKgCell value={S.inTransitKg} />');
    expect(page).toContain('render: (r) => <SupplyKgCell value={r.poPendingKg} />, summary: S ? <SupplyKgCell value={S.poPendingKg} />');
    expect(read('position/positionUi.tsx')).toContain('if (pending === null) return <SupplyKgCell value={value} />;');
    expect(page).toContain('summary: S ? <Delivery7dCell deliveryKg={S.delivery7dKg} />');
    expect(page).toContain('summary: S ? <SohCell soh={S.sohKg}');
    const src = read('position/zeroTone.ts');
    expect(src).not.toMatch(/#[0-9a-f]{3,6}|text-(gray|red|green|emerald|slate)-/i);
    const brand = read('theme/brand.css');
    for (const token of ['--danger: #', '--info-soft: ', '--info-soft-fg: #']) expect(brand.split(token).length - 1, token).toBeGreaterThanOrEqual(2);
    expect(brand).toContain('--fg-muted:');
  });
});
