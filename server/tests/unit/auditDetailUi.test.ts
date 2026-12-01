// AC-ADM-03.5 → .8 (UI-7): chi tiết nhật ký hiện "trường: trước → sau". Hàm thuần của client nạp thẳng; phần giao diện quét mã nguồn
// dạng văn bản (CI server không cài thư viện client); hành vi thật đo trên trình duyệt, ghi ở mô tả PR.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isSecretKey, parseAuditDetail, TOTAL_KG_KEY, VISIBLE_ROWS, type ChangeRow } from '../../../client/src/audit/auditDetailLogic.js';

const view = readFileSync(path.resolve(__dirname, '../../../client/src/audit/AuditDetail.tsx'), 'utf8');

function rows(detail: unknown): ChangeRow[] {
  const parsed = parseAuditDetail(JSON.stringify(detail));
  if (parsed.kind !== 'rows') throw new Error('không phải danh sách dòng');
  return parsed.rows;
}

describe('AC-ADM-03.5: mỗi trường một dòng, trước → sau', () => {
  it('AC-ADM-03.5: sửa: trường đổi có cả trước và sau và đứng trước; trường giữ nguyên chỉ hiện một lần', () => {
    expect(rows({ old: { reason: 'A', qtyKg: 100, note: null }, new: { reason: 'A', qtyKg: 200, note: 'xong' } })).toEqual([
      { key: 'qtyKg', before: 100, after: 200 },
      { key: 'note', before: null, after: 'xong' },
      { key: 'reason', after: 'A', same: true },
    ]);
  });

  it('AC-ADM-03.5: tạo mới (old null) chỉ có giá trị sau; xóa (new null) chỉ có giá trị trước', () => {
    expect(rows({ old: null, new: { demandKg: 5800 } })).toEqual([{ key: 'demandKg', after: 5800 }]);
    expect(rows({ old: { roleName: 'Kho tạm' }, new: null })).toEqual([{ key: 'roleName', before: 'Kho tạm' }]);
  });

  it('AC-ADM-03.5: khóa chỉ có ở một bên chỉ hiện bên đó', () => {
    expect(rows({ old: { isTracked: true }, new: { isTracked: false, poPendingKg: 10 } })).toEqual([
      { key: 'isTracked', before: true, after: false },
      { key: 'poPendingKg', after: 10 },
    ]);
  });

  it('AC-ADM-03.5: đổi quyền: bớt là phía trước, thêm là phía sau', () => {
    expect(rows({ added: ['block.create'], removed: ['import.run'] })).toEqual([
      { key: 'added', after: ['block.create'] },
      { key: 'removed', before: ['import.run'] },
    ]);
  });

  it('AC-ADM-03.5: tóm tắt kế hoạch giao: tổng cũ và tổng mới ghép một dòng, giữ nguyên số server ghi (G3)', () => {
    expect(rows({ changedCells: 4, oldTotalKg: 12000, newTotalKg: 14500 })).toEqual([
      { key: 'changedCells', after: 4 },
      { key: TOTAL_KG_KEY, before: 12000, after: 14500 },
    ]);
  });
});

describe('AC-ADM-03.6: gập khi dài', () => {
  it('AC-ADM-03.6: hiện 3 dòng đầu, phần sau trong .collapse-grid, nút "Xem thêm (n)" có aria-expanded', () => {
    expect(VISIBLE_ROWS).toBe(3);
    expect(view).toContain('rows.slice(0, VISIBLE_ROWS)');
    expect(view).toContain('className="collapse-grid w-full"');
    expect(view).toContain('aria-expanded={open}');
    expect(view).toContain('t.audit.detail.showMore(rest.length)');
  });
});

describe('AC-ADM-03.7: dữ liệu không đọc được thành đối tượng', () => {
  it.each(['Sai mật khẩu', '{"old":{"a":1', '[1,2]', '"chuỗi"', '12', 'null'])('AC-ADM-03.7: %s hiện nguyên văn', (detail) => {
    expect(parseAuditDetail(detail)).toEqual({ kind: 'text', text: detail });
  });

  it('AC-ADM-03.7: old hoặc new không phải đối tượng thì hiện cả chuỗi, không vỡ', () => {
    expect(parseAuditDetail('{"old":"A","new":"B"}')).toEqual({ kind: 'text', text: '{"old":"A","new":"B"}' });
  });

  it('AC-ADM-03.7: khối chữ dùng font-mono, tự xuống dòng', () => {
    expect(view).toMatch(/<pre className="[^"]*whitespace-pre-wrap break-words[^"]*font-mono[^"]*">\{parsed\.text\}<\/pre>/);
  });
});

describe('AC-ADM-03.8: ẩn trường nhạy cảm', () => {
  it.each(['password', 'passwordHash', 'newPassword', 'PasswordHash', 'refreshToken', 'tokenHash', 'jwtSecret', 'Mật khẩu'])('AC-ADM-03.8: %s là khóa nhạy cảm', (key) => {
    expect(isSecretKey(key)).toBe(true);
  });

  it.each(['username', 'reason', 'blockedQtyKg', 'requestStatus', 'added', 'changedFields'])('AC-ADM-03.8: %s không bị ẩn', (key) => {
    expect(isSecretKey(key)).toBe(false);
  });

  it('AC-ADM-03.8: bỏ khóa nhạy cảm ở old/new, ở ngoài và ở đối tượng lồng', () => {
    const parsed = parseAuditDetail(JSON.stringify({ old: null, new: { username: 'a', passwordHash: 'x1', extra: { token: 'x2', ok: 1 } }, accessToken: 'x3' }));
    expect(parsed).toEqual({ kind: 'rows', rows: [{ key: 'username', after: 'a' }, { key: 'extra', after: { ok: 1 } }] });
  });

  it('AC-ADM-03.8: mảng JSON và chuỗi bị cắt cũng không lộ giá trị', () => {
    for (const detail of ['[{"password":"x1","id":1}]', '{"old":{"passwordHash":"x1","a":"', '{"new":{"token":"x1']) {
      expect(JSON.stringify(parseAuditDetail(detail))).not.toContain('x1');
    }
  });
});
