// Giao diện TO chờ xuất, chờ về (AC-POS-01.94 → .106). Cùng thông lệ với positionDetailLayout.test.ts: hàm thuần import thẳng từ client/src,
// phần React kiểm bằng quét mã nguồn. Bố cục (AC-POS-01.104) đo bằng trình duyệt, số đo ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { projectionEventIndexes, type ProjectionDayLike } from '../../../client/src/position/detailLogic.js';
import { en, vi } from '../../../client/src/i18n/messages/position.js';
import { EXPORT_COLUMN_KEYS } from '../../src/modules/position/domain/positionExport.js';

const client = path.resolve(__dirname, '../../../client/src');
const read = (file: string) => readFileSync(path.join(client, file), 'utf8').replace(/\r\n/g, '\n');
const ui = read('position/positionUi.tsx');
const inTransit = ui.slice(ui.indexOf('export function InTransitCell'), ui.indexOf('/** Ô "Mã NL"'));
const doi = ui.slice(ui.indexOf('export function DoiCell'), ui.indexOf('export function FlagSummary'));

describe('AC-POS-01.94, .95: ô Đi đường và tiêu đề cột', () => {
  it('tiêu đề "Đi đường (kg)" / "Chờ xuất · về"; chú thích ghi kg và số TO từng chiều', () => {
    expect(vi.page.col.head.inTransit).toEqual({ h1: 'Đi đường (kg)', h2: 'Chờ xuất · về' });
    expect(vi.page.col.pendingOutLabel('1,000', '2')).toBe('Chờ xuất 1,000 kg (2 TO)');
    expect(vi.page.col.pendingInLabel('150', '1')).toBe('Chờ về 150 kg (1 TO)');
    expect(en.page.col.pendingOutLabel('1,000', '2')).toBe('To ship 1,000 kg (2 TO)');
  });
  it('số chính như cũ; chờ xuất đậm màu chữ thường (không đỏ), chờ về màu primary, một dòng, có chữ cho trình đọc màn hình', () => {
    expect(inTransit).toContain('main={<SupplyKgCell value={value} />}');
    expect(inTransit).toContain('<span className="font-semibold text-fg">−{kg(pending.outKg)}</span>');
    expect(inTransit).toContain('<span className="text-primary">+{kg(pending.inKg)}</span>');
    expect(inTransit).toContain('whitespace-nowrap');
    expect(inTransit).toContain('<span className="sr-only">{full}</span>');
    expect(inTransit).not.toMatch(/danger|critical/);
    expect(inTransit).not.toMatch(/outKg\s*[-+]\s*pending\.inKg|inKg\s*[-+]\s*pending\.outKg/); // không bù trừ (BR-81)
  });
});

describe('AC-POS-01.96, .97: "sau xuất" cạnh số DOI', () => {
  it('cùng dòng, bên trái số DOI; tô theo token nhãn mức khi Cảnh báo, Nguy cấp; tên mức trong chú thích', () => {
    expect(vi.page.col.afterShip('48.0')).toBe('sau xuất 48.0');
    expect(vi.page.col.afterShipLabel('15.0', 'Cảnh báo')).toBe('Sau khi xuất còn 15.0 ngày (Cảnh báo)');
    expect(doi.indexOf('data-testid="after-ship"')).toBeLessThan(doi.lastIndexOf('{main}'));
    expect(doi).toContain("const alert = afterShip.level === 'CRITICAL' || afterShip.level === 'WARNING';");
    expect(doi).toContain('${LEVEL_BADGE[afterShip.level]}');
    expect(doi).toContain('levelLabel(t, afterShip.level)');
    expect(doi).not.toMatch(/availableKg|dailyKg/); // không tự chia (G3)
  });
});

describe('AC-POS-01.100 → .102: mục TO chờ ở chi tiết cặp', () => {
  const section = read('position/PairTransferSections.tsx');
  const body = read('position/PositionDetailBody.tsx');
  it('chỉ khi có dữ liệu; "Xuất sang X" / "Về từ D", "quá ngày", câu "Sau khi xuất" chỉ khi server trả afterShip', () => {
    expect(body).toContain('{pendingList.length > 0 && (');
    expect(vi.pending.title(1)).toBe('TO chờ xuất, chờ về (1)');
    expect(vi.pending.out('X')).toBe('Xuất sang X');
    expect(vi.pending.in('D')).toBe('Về từ D');
    expect(vi.pending.overdue).toBe('quá ngày');
    expect(vi.pending.afterShip('4,800', '48.0', null)).toBe('Sau khi xuất: còn 4,800 kg · 48.0 ngày');
    expect(section).toContain('{x.overdue &&');
    expect(section).toContain('{afterShip && <p');
  });
});

describe('AC-POS-01.105: không đổi file Excel', () => {
  it('không thêm cột xuất cho TO chờ', () => {
    expect(EXPORT_COLUMN_KEYS.filter((k) => /pending(Transfer)|afterShip/i.test(k))).toEqual([]);
  });
});

describe('AC-POS-01.106: bảng dự phóng', () => {
  const day = (over: Partial<ProjectionDayLike> = {}): ProjectionDayLike => ({ plannedKg: 0, inTransitKg: 0, plannedOutKg: 0, plannedInKg: 0, suggestedKg: 0, state1: 'OK', state2: 'OK', ...over });
  it('ngày có TO chờ xuất hoặc chờ về là ngày sự kiện, kể cả khi hai chiều bằng nhau', () => {
    expect(projectionEventIndexes([day(), day(), day({ plannedOutKg: 200 }), day(), day({ plannedInKg: 200 }), day({ plannedOutKg: 5, plannedInKg: 5 }), day(), day()])).toEqual([0, 2, 4, 5, 7]);
  });
  it('ô "Hàng về" ghi "Chờ xuất −…", "Chờ về +…"', () => {
    const table = read('position/ProjectionSection.tsx');
    expect(vi.projection.pendingOut).toBe('Chờ xuất');
    expect(vi.projection.pendingIn).toBe('Chờ về');
    expect(table).toContain('{pj.pendingOut} <strong className="font-semibold">−{fmt.kg(d.plannedOutKg)}</strong>');
    expect(table).toContain('{pj.pendingIn} <strong className="font-semibold text-primary">+{fmt.kg(d.plannedInKg)}</strong>');
  });
});
