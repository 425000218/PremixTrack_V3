// Thanh điều hướng bên trái (US-ALL-07). Hai dạng dùng chung một danh sách mục (NavList):
//  - Sidebar (từ 768px): mở rộng (biểu tượng + nhãn) hoặc chỉ biểu tượng; trạng thái thu gọn chỉ ở React state, KHÔNG lưu trình duyệt (AC-ALL-07.4, AC-ALL-04.7).
//  - NavDrawer (dưới 768px): ngăn kéo từ trái, lớp phủ, khóa cuộn trang, giữ Tab trong ngăn kéo, đóng bằng Esc/lớp phủ/nút đóng/chọn mục/Back/đổi cỡ (AC-ALL-07.5, .12).
// Chỉ dùng API trình duyệt sẵn có, không thêm thư viện.
import { useEffect, useRef, type RefObject } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n';
import { groupMenu, isActivePath, type MenuItem } from './menu';
import { Icon } from './navIcons';

export const DRAWER_ID = 'app-drawer';
export const SIDEBAR_ID = 'app-sidebar';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

function NavList({ items, collapsed, onNavigate }: { items: MenuItem[]; collapsed: boolean; onNavigate?: () => void }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const sections = groupMenu(items);
  return (
    <nav aria-label={t.layout.mainMenu} className="flex flex-col gap-1 p-2">
      {sections.map((s, i) => (
        <div key={s.group} className="flex flex-col gap-0.5">
          {collapsed ? (
            i > 0 && <hr className="mx-2 my-1 border-line" />
          ) : (
            <p className="px-3 pb-1 pt-3 text-xs font-medium uppercase tracking-wide text-fg-muted">{t.layout.groups[s.group]}</p>
          )}
          {s.items.map((m) => {
            const label = t.layout.menu[m.label];
            if (m.external) {
              // Trang ngoài giao diện (Swagger): tab mới, không chọn mục; nhãn nói rõ mở tab mới cho người dùng đọc màn hình (AC-DOC-02.1).
              const newTabLabel = `${label} (${t.layout.opensInNewTab})`;
              return (
                <a
                  key={m.to}
                  href={m.to}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={onNavigate}
                  aria-label={newTabLabel}
                  title={collapsed ? newTabLabel : t.layout.opensInNewTab}
                  className={`relative flex min-h-10 items-center gap-3 rounded border border-transparent px-3 text-sm text-fg hover:border-line-strong hover:bg-surface-muted hover:underline ${FOCUS_RING} ${
                    collapsed ? 'justify-center px-0' : ''
                  }`}
                >
                  <Icon name={m.icon} />
                  {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                </a>
              );
            }
            const active = isActivePath(m.to, pathname);
            return (
              <NavLink
                key={m.to}
                to={m.to}
                end={m.to === '/'}
                onClick={onNavigate}
                // Thu gọn: không còn chữ nên tên truy cập và gợi ý nằm ở aria-label/title (AC-ALL-07.3, .8).
                aria-label={collapsed ? label : undefined}
                title={collapsed ? label : undefined}
                className={`relative flex min-h-10 items-center gap-3 rounded border border-transparent px-3 text-sm text-fg hover:border-line-strong hover:bg-surface-muted hover:underline ${FOCUS_RING} ${
                  active ? 'bg-surface-muted font-semibold' : ''
                } ${collapsed ? 'justify-center px-0' : ''}`}
              >
                {/* Dấu nhận diện `accent` cạnh mục đang chọn (AC-ALL-07.7); mục chọn còn khác mục thường ở chữ đậm và nền, không chỉ ở màu. */}
                {active && <span aria-hidden="true" className="absolute inset-y-1.5 left-0 w-1 rounded-sm bg-accent" />}
                <Icon name={m.icon} />
                {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                {/* Điểm nhấn vàng nhỏ (8px) bổ sung cho vạch accent; nền vàng luôn kèm highlight-fg (AC-ALL-06.8), không dùng vàng làm chữ. */}
                {active && <span aria-hidden="true" className="size-2 shrink-0 rounded-sm bg-highlight text-highlight-fg" />}
              </NavLink>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

/** Sidebar cố định từ 768px. `expanded` do AppLayout quyết (mặc định theo độ rộng, nút thu gọn đổi trong phiên). */
export function Sidebar({ items, expanded, onToggle }: { items: MenuItem[]; expanded: boolean; onToggle: () => void }) {
  const { t } = useI18n();
  const toggleLabel = expanded ? t.layout.sidebar.collapse : t.layout.sidebar.expand;
  return (
    <aside id={SIDEBAR_ID} className={`flex shrink-0 flex-col border-r border-line bg-surface ${expanded ? 'w-60' : 'w-[57px]'}`}>
      {/* Danh sách mục cuộn DỌC trong khung khi không đủ chỗ (AC-ALL-07.11); khung dính đỉnh khi cuộn trang. */}
      <div className="sticky top-0 flex max-h-screen flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto">
          <NavList items={items} collapsed={!expanded} />
        </div>
        <div className="border-t border-line p-2">
          <button
            type="button"
            onClick={onToggle}
            aria-label={toggleLabel}
            title={toggleLabel}
            aria-expanded={expanded}
            aria-controls={SIDEBAR_ID}
            className={`flex min-h-10 w-full items-center gap-3 rounded px-3 text-sm text-fg hover:bg-surface-muted ${FOCUS_RING} ${expanded ? '' : 'justify-center px-0'}`}
          >
            <Icon name={expanded ? 'panelLeftClose' : 'panelLeftOpen'} />
            {expanded && <span className="min-w-0 truncate">{toggleLabel}</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Ngăn kéo cho màn hẹp. Gỡ khỏi DOM khi đóng; trả tiêu điểm về `returnFocusRef` (nút menu) khi đóng. */
export function NavDrawer({
  items,
  onClose,
  returnFocusRef,
}: {
  items: MenuItem[];
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
}) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const firstPath = useRef(pathname);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Mở: chuyển tiêu điểm vào ngăn kéo, khóa cuộn trang. Đóng/gỡ: gỡ khóa, trả tiêu điểm về nút menu.
  useEffect(() => {
    const returnTarget = returnFocusRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      returnTarget?.focus();
    };
  }, [returnFocusRef]);

  // Esc đóng; Tab/Shift+Tab xoay vòng trong ngăn kéo (không thoát ra trang nền).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab') return;
      const nodes = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      if (nodes.length === 0) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      const active = document.activeElement;
      if (!panelRef.current?.contains(active)) {
        e.preventDefault();
        first.focus();
      } else if (e.shiftKey && active === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && active === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // Đổi trang (chọn mục, nút Back của trình duyệt) thì đóng.
  useEffect(() => {
    if (pathname !== firstPath.current) onCloseRef.current();
  }, [pathname]);

  return (
    <div className="fixed inset-0 z-40 md:hidden">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-overlay" />
      <div
        ref={panelRef}
        id={DRAWER_ID}
        role="dialog"
        aria-modal="true"
        aria-label={t.layout.mainMenu}
        className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line-strong bg-surface"
      >
        <div className="flex items-center justify-end border-b border-line p-2">
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            aria-label={t.layout.closeMenu}
            title={t.layout.closeMenu}
            className={`flex size-10 items-center justify-center rounded text-fg hover:bg-surface-muted ${FOCUS_RING}`}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          <NavList items={items} collapsed={false} />
        </div>
      </div>
    </div>
  );
}
