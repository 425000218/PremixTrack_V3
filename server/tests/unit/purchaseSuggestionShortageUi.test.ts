// Kiểm tĩnh giao diện cột "Thiếu nguồn 28 ngày" và nút "Dùng số này" ở tab Gợi ý (AC-SUP-07.17 → .19, Q-132).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (p: string) => readFileSync(join(__dirname, '../../../client/src', p), 'utf8').replace(/\r\n/g, '\n');
const tab = read('purchase-requests/SuggestionsTab.tsx');
const column = tab.slice(tab.indexOf("key: 'sourceShortageKg'"), tab.indexOf("key: 'qty'"));

describe('AC-SUP-07.18: cột "Thiếu nguồn 28 ngày"', () => {
  it('AC-SUP-07.18: đứng sau cột Gợi ý, hiện mặc định, sắp xếp được; null → "—"', () => {
    expect(tab.indexOf("key: 'suggestedKg'")).toBeLessThan(tab.indexOf("key: 'sourceShortageKg'"));
    expect(column).toContain("sortKey: 'sourceShortageKg'");
    expect(column).not.toMatch(/defaultHidden|minor: true/);
    expect(column).toContain('if (shortageKg === null) return <span className="text-fg-muted">{t.position.dash}</span>;');
    expect(column).toContain('{kg(shortageKg)}');
  });

  it('AC-SUP-07.17 (G3): số do server trả, giao diện không tính, không làm tròn', () => {
    expect(read('purchase-requests/purchaseRequestApi.ts')).toContain('sourceShortageKg: number | null;');
    expect(tab).not.toMatch(/Math\.(round|ceil|floor)/);
    expect(column).not.toMatch(/baseKg|suggestedKg/);
  });
});

describe('AC-SUP-07.19: nút "Dùng số này"', () => {
  it('AC-SUP-07.19: chỉ người tạo được đề nghị thấy; bấm chọn dòng, điền đúng số vào ô Số lượng, giữ NCC và ngày đã sửa, không gọi API', () => {
    expect(column).toMatch(/\{canCreate && \(\s*<Button/);
    expect(column).toContain('onClick={() => fillShortage(r, shortageKg)}');
    const fill = /function fillShortage\([\s\S]*?\n  \}\n/.exec(tab)?.[0] ?? '';
    expect(fill).toContain('...(cur.get(keyOf(row)) ?? draftOf(row)), qty: String(shortageKg)');
    expect(fill).not.toMatch(/createRequests|setConfirming/);
  });

  it('AC-SUP-07.19: chữ nút, tiêu đề cột và câu giải thích có VI và EN, nói rõ khác Lượng BR-25 và khác số thiếu nguồn ở màn khác', () => {
    expect(tab).toContain('lines={[sg.help, sg.shortageHelp]}'); // UI-10: câu giải thích ẩn sau nút "Cách tính" (AC-ALL-07.22)
    const msg = read('i18n/messages/purchaseRequests.ts');
    for (const k of ['shortage28:', 'shortage28Line2:', 'useShortage:', 'useShortageTip:', 'useShortageAria:', 'shortageHelp:']) expect(msg.split(k).length - 1, k).toBe(2);
    expect(msg).toContain("useShortage: 'Dùng số này'");
    expect(msg).toContain('khác Lượng BR-25 và khác số thiếu nguồn ở Kế hoạch giao, Vị thế');
  });
});
