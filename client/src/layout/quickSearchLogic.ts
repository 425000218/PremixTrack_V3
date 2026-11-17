// Tìm nhanh màn hình (Ctrl K, US-LAY-07, AC-LAY-07.3 → .5). Hàm thuần: không React, không API, không kho trình duyệt (AC-LAY-07.8).
// Danh sách gốc là `visibleMenu(MENU, can)` (cùng nguồn với thanh bên, không khai báo danh sách thứ hai); ở đây chỉ dựng nhãn VI + EN và lọc.
import type { Messages } from '../i18n';
import type { MenuItem } from './menu';

export interface QuickEntry {
  to: string;
  label: MenuItem['label'];
  group: MenuItem['group'];
  icon: MenuItem['icon'];
  /** Chuỗi để so khớp: tên màn và tên nhóm ở CẢ HAI ngôn ngữ, đã bỏ dấu và hạ chữ thường. */
  haystack: string;
}

const COMBINING = new RegExp('[' + String.fromCharCode(0x300) + '-' + String.fromCharCode(0x36f) + ']', 'g');

/** Bỏ dấu, `đ` → `d`, hạ chữ thường ("vi the" khớp "Vị thế"). */
export const foldText = (s: string): string =>
  s.normalize('NFD').replace(COMBINING, '').replaceAll(String.fromCharCode(0x111), 'd').replaceAll(String.fromCharCode(0x110), 'd').toLowerCase();

export function buildQuickEntries(items: readonly MenuItem[], vi: Messages, en: Messages): QuickEntry[] {
  return items.map((m) => ({
    to: m.to,
    label: m.label,
    group: m.group,
    icon: m.icon,
    haystack: foldText([vi.layout.menu[m.label], en.layout.menu[m.label], vi.layout.groups[m.group], en.layout.groups[m.group]].join(' ')),
  }));
}

/** Rỗng → tất cả theo thứ tự menu; có chữ → mục có chứa chuỗi đã bỏ dấu (giữ thứ tự menu). */
export function filterQuickEntries(entries: readonly QuickEntry[], query: string): QuickEntry[] {
  const q = foldText(query.trim());
  return q === '' ? [...entries] : entries.filter((e) => e.haystack.includes(q));
}

/** Ô tìm nhanh có mở khi bấm Ctrl K / ⌘K không (không mở khi có hộp thoại hoặc ngăn kéo, AC-LAY-07.2). */
export function isQuickSearchKey(e: { key: string; ctrlKey: boolean; metaKey: boolean; altKey: boolean }): boolean {
  return (e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k';
}

/** Mục đang chọn sau khi bấm ↓ (+1) hoặc ↑ (−1): không vượt đầu và cuối; danh sách rỗng → -1. */
export function stepActive(active: number, step: 1 | -1, count: number): number {
  if (count <= 0) return -1;
  return Math.min(count - 1, Math.max(0, active + step));
}
