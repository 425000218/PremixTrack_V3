// Nút thu gọn / mở tất cả nhóm và bề ngang cố định của thanh bên (AC-ALL-07.26, AC-ALL-07.28; chủ dự án duyệt mẫu B 03/12/2026).
// sidebarGroups.ts là hàm thuần nên chạy thật; giao diện kiểm tĩnh bằng đọc mã (CI server không cài thư viện client).
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';

const clientSrc = path.resolve(__dirname, '../../../client/src');
const read = (rel: string) => readFileSync(path.join(clientSrc, rel), 'utf8').replace(/\r\n/g, '\n');

interface Mod {
  groupsAction(groups: readonly string[], collapsed: readonly string[], current: string | null): 'collapse' | 'expand';
  toggleAllGroups(groups: readonly string[], collapsed: readonly string[], current: string | null): string[];
}
const m = (await import(pathToFileURL(path.join(clientSrc, 'layout/sidebar/sidebarGroups.ts')).href)) as Mod;
const sidebar = read('layout/Sidebar.tsx');
const ALL = ['monitor', 'planning', 'reports', 'data', 'admin'];

describe('AC-ALL-07.26: thu gọn / mở tất cả nhóm', () => {
  it('còn nhóm khác nhóm đang xem đang mở → thu gọn, giữ mở nhóm đang xem', () => {
    expect(m.groupsAction(ALL, [], 'monitor')).toBe('collapse');
    expect(m.toggleAllGroups(ALL, [], 'monitor')).toEqual(['planning', 'reports', 'data', 'admin']);
    expect(m.groupsAction(ALL, ['planning', 'reports', 'data'], 'monitor')).toBe('collapse'); // còn admin mở
  });
  it('nhóm đang xem đang gập mà nhóm khác còn mở → thu gọn xong nhóm đang xem được mở', () => {
    expect(m.toggleAllGroups(ALL, ['monitor'], 'monitor')).not.toContain('monitor');
  });
  it('đã gập hết (nhóm đang xem mở hoặc gập) → mở tất cả', () => {
    for (const collapsed of [['planning', 'reports', 'data', 'admin'], ALL]) {
      expect(m.groupsAction(ALL, collapsed, 'monitor')).toBe('expand');
      expect(m.toggleAllGroups(ALL, collapsed, 'monitor')).toEqual([]);
    }
  });
  it('bấm hai lần quay về mở hết; trang không thuộc nhóm nào thì gập hết', () => {
    expect(m.toggleAllGroups(ALL, m.toggleAllGroups(ALL, [], 'data'), 'data')).toEqual([]);
    expect(m.toggleAllGroups(ALL, [], null)).toEqual(ALL);
    expect(m.groupsAction(ALL, ALL, null)).toBe('expand');
  });
  it('khóa của nhóm không vẽ (không có quyền) giữ nguyên', () => {
    expect(m.toggleAllGroups(['monitor', 'data'], ['admin'], 'monitor')).toEqual(['admin', 'data']);
    expect(m.toggleAllGroups(['monitor', 'data'], ['admin', 'data'], 'monitor')).toEqual(['admin']);
  });
  it('chủ dự án đổi 04/12/2026: không còn dòng "MENU"; nút nằm giữa hai công tắc ở chân thanh', () => {
    expect(sidebar).not.toMatch(/MenuHeading|menuHeading/);
    expect(read('i18n/messages/layout.ts')).not.toContain('menuHeading');
    expect(read('layout/UtilityCluster.tsx')).toMatch(/<ThemeToggle compact=\{vertical\} \/>\s*\{middle\}\s*<LanguageSwitch compact=\{vertical\} \/>/);
  });
  it('nút: chỉ ở thanh bên đầy đủ, hai biểu tượng, aria-label + title + aria-controls, nhớ qua useGroupCollapse', () => {
    expect(sidebar).toContain("middle={mode === 'full' ? <ToggleAllButton items={items} controls={navId} groups={groups} /> : null}");
    expect(sidebar).toContain('if (sections.length < 2) return null;');
    expect(sidebar).toContain("action === 'collapse' ? ChevronsDownUp : ChevronsUpDown");
    for (const attr of ['aria-label={label}', 'title={label}', 'aria-controls={controls}', 'size-7', 'hover:bg-primary-tint']) expect(sidebar, attr).toContain(attr);
    expect(sidebar).toContain('<NavList id={navId} ');
    expect(sidebar).toContain('<nav id={id} ');
    expect(sidebar).toContain('save(toggleAllGroups(all, saved.groups, current));');
    expect(sidebar).toContain('<NavList items={items} collapsed={false} counts={counts} />'); // ngăn kéo: không có nhóm gập được
    expect(sidebar).toContain('<UtilityCluster />'); // chân ngăn kéo không có nút giữa
    const lay = read('i18n/messages/layout.ts');
    for (const s of ["collapseAll: 'Thu gọn tất cả nhóm'", "expandAll: 'Mở tất cả nhóm'", "collapseAll: 'Collapse all groups'", "expandAll: 'Expand all groups'"]) expect(lay).toContain(s);
  });
});

describe('AC-ALL-07.28: bề ngang thanh bên không đổi', () => {
  it('khung cuộn giữ sẵn chỗ thanh cuộn; bề rộng cố định theo chế độ, không co', () => {
    expect(sidebar).toContain("mode === 'full' ? '[scrollbar-gutter:stable]' : '[scrollbar-gutter:stable_both-edges]'");
    expect(sidebar).toContain('<div className={`${SCROLL_AREA} [scrollbar-gutter:stable]`}>'); // ngăn kéo
    expect(sidebar).toContain("mode === 'full' ? 'w-64' : mode === 'rail' ? 'w-20' : 'w-0'");
    expect(sidebar).toMatch(/h-dvh shrink-0 flex-col/);
  });
  it('nhãn dài bị cắt, chip số không xuống dòng, công tắc chân không co giãn theo chữ', () => {
    expect(sidebar).toContain('<span className="min-w-0 flex-1 truncate">{label}</span>');
    expect(sidebar).toContain('<span className="min-w-0 truncate">{title}</span>');
    expect(sidebar.match(/whitespace-nowrap rounded-chip/g)).toHaveLength(2);
    expect(read('ui/styles.ts')).toMatch(/SEGMENT_GROUP = '[^']*shrink-0/);
  });
});
