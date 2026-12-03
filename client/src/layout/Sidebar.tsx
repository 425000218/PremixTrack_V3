// Thanh điều hướng bên trái (US-ALL-07). Hai dạng dùng chung một danh sách mục (NavList):
//  - Sidebar (từ 768px): ba trạng thái mở đầy đủ / dải biểu tượng / ẩn; trạng thái nhớ theo người dùng ở sidebar/sidebarMode.ts (AC-LAY-01.x, thay AC-ALL-07.4).
//  - NavDrawer (dưới 768px): ngăn kéo từ trái, lớp phủ, khóa cuộn trang, giữ Tab trong ngăn kéo, đóng bằng Esc/lớp phủ/nút đóng/chọn mục/Back/đổi cỡ (AC-ALL-07.5, .12).
// Chỉ dùng API trình duyệt sẵn có, không thêm thư viện.
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ChevronDown, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { TRANSITION } from '../ui/styles';
import { useCollapseMotion } from '../ui/useCollapseMotion';
import { groupMenu, isActivePath, type MenuGroupKey, type MenuItem } from './menu';
import { navBadgeOf, type NavBadge, type NavCounts } from './navCounts';
import { BrandLogo } from './BrandLogo';
import { Icon } from './navIcons';
import { UtilityCluster } from './UtilityCluster';
import { groupBadgeTotal, groupBadges, groupsAction, isGroupOpen, readCollapsedGroups, toggleAllGroups, toggleGroup, writeCollapsedGroups } from './sidebar/sidebarGroups';
import { sidebarStore, type SidebarMode } from './sidebar/sidebarMode';

export const DRAWER_ID = 'app-drawer';
export const SIDEBAR_ID = 'app-sidebar';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

/**
 * Khung cuộn danh sách mục (AC-ALL-07.25): thanh cuộn mảnh và chỗ của nó luôn được giữ sẵn (`scrollbar-gutter`), nên bề rộng mục không đổi
 * khi nội dung tràn hay hết tràn. Dải biểu tượng giữ chỗ cả hai bên để biểu tượng vẫn nằm giữa 80px.
 */
const SCROLL_AREA = 'min-h-0 flex-1 overflow-y-auto overflow-x-hidden [scrollbar-width:thin]';
/** Dải chân chừa đúng rãnh thanh cuộn của danh sách mục, để mép hai nút thẳng với mép các mục menu (AC-LAY-06.2, sửa 03/12/2026). */
const FOOTER_GUTTER = 'overflow-hidden [scrollbar-gutter:stable] [scrollbar-width:thin]';

/** Chip số đếm (B7, AC-LAY-09.4): Nguy cấp = nền đỏ nhạt chữ đỏ như nhãn mức; hai số đề nghị = nền xanh nhạt. Mục đang chọn (nền xanh đặc) dùng chip sáng để vẫn đọc được. */
function countChipClass(key: NavBadge['key'] | null, active: boolean): string {
  if (key === 'positionCritical') return 'border border-danger/40 bg-danger-soft text-danger-soft-fg';
  return active ? 'bg-primary-fg text-primary' : 'bg-primary-tint text-primary';
}

/** Trạng thái gập nhóm của người đang đăng nhập (AC-ALL-07.20): đọc từ kho đã lưu (sidebar/sidebarGroups.ts), đổi người dùng thì đọc lại. */
function useGroupCollapse() {
  const userId = useAuth().user?.userId ?? null;
  const [saved, setSaved] = useState(() => ({ userId, groups: readCollapsedGroups(sidebarStore(), userId) }));
  if (saved.userId !== userId) setSaved({ userId, groups: readCollapsedGroups(sidebarStore(), userId) });
  function save(groups: string[]) {
    writeCollapsedGroups(sidebarStore(), userId, groups);
    setSaved({ userId, groups });
  }
  return {
    collapsedGroups: saved.groups,
    onToggleGroup(group: MenuGroupKey) {
      save(toggleGroup(saved.groups, group));
    },
    onToggleAll(all: readonly MenuGroupKey[], current: MenuGroupKey | null) {
      save(toggleAllGroups(all, saved.groups, current));
    },
  };
}

/**
 * Một nhóm mục có tiêu đề bấm được (AC-ALL-07.20). Gập bằng `.collapse-grid` (200ms, tắt khi giảm chuyển động); đã gập hẳn thì `hidden`
 * nên mục ra khỏi thứ tự Tab. Mọi nhóm đều gập được. Khi đang gập, tiêu đề nói thay cho các mục bị ẩn: người dùng đang ở trong nhóm này
 * (chữ và chấm màu primary, `aria-current`) và tổng số đếm của các mục.
 */
function NavGroup({ title, open, current, badges, onToggle, children }: { title: string; open: boolean; current: boolean; badges: NavBadge[]; onToggle: () => void; children: ReactNode }) {
  const { t } = useI18n();
  const panelId = useId();
  const moving = useCollapseMotion(open);
  const closed = !open && !moving;
  const here = !open && current;
  const total = open ? null : groupBadgeTotal(badges);
  const summary = badges.map((b) => t.layout.navCount[b.key](b.text)).join(', ');
  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        aria-current={here ? 'true' : undefined}
        title={here ? t.layout.sidebar.groupCurrent : undefined}
        onClick={onToggle}
        className={`mt-1 flex min-h-8 w-full items-center gap-2 rounded-control px-3 text-left text-[11px] font-bold uppercase tracking-widest hover:bg-surface-muted hover:text-primary ${TRANSITION} ${FOCUS_RING} ${
          here ? 'text-primary' : 'text-fg-muted'
        }`}
      >
        <span className="min-w-0 truncate">{title}</span>
        {here && (
          <>
            <span data-nav-group-current aria-hidden="true" className="size-2 shrink-0 rounded-pill bg-primary" />
            <span className="sr-only">{t.layout.sidebar.groupCurrent}</span>
          </>
        )}
        <span className="ml-auto flex shrink-0 items-center gap-2">
          {total && (
            <span data-nav-group-count title={summary} className={`whitespace-nowrap rounded-chip px-1.5 text-[11px] font-bold leading-5 tracking-normal ${countChipClass(total.critical ? 'positionCritical' : null, false)}`}>
              <span aria-hidden="true">{total.text}</span>
              <span className="sr-only">{summary}</span>
            </span>
          )}
          <ChevronDown aria-hidden="true" focusable="false" className={`size-3.5 shrink-0 transition-transform duration-200 ease-out motion-reduce:transition-none ${open ? '' : '-rotate-90'}`} />
        </span>
      </button>
      <div className="collapse-grid" data-collapsed={!open || undefined} data-moving={moving || undefined}>
        <div id={panelId} hidden={closed}>
          <div className="flex flex-col gap-0.5">{children}</div>
        </div>
      </div>
    </div>
  );
}

/**
 * Dòng đầu menu (AC-ALL-07.26): nhãn "Menu" như tiêu đề nhóm và nút biểu tượng thu gọn / mở tất cả nhóm. Biểu tượng, `aria-label`,
 * `title` nói việc SẼ xảy ra khi bấm.
 */
function MenuHeading({ action, controls, onToggle }: { action: 'collapse' | 'expand'; controls: string; onToggle: () => void }) {
  const { t } = useI18n();
  const label = action === 'collapse' ? t.layout.sidebar.collapseAll : t.layout.sidebar.expandAll;
  const Glyph = action === 'collapse' ? ChevronsDownUp : ChevronsUpDown;
  return (
    <div className="flex items-center justify-between gap-2 pl-3">
      <span className="min-w-0 truncate text-[11px] font-bold uppercase tracking-widest text-fg-muted">{t.layout.sidebar.menuHeading}</span>
      <button
        type="button"
        aria-label={label}
        title={label}
        aria-controls={controls}
        onClick={onToggle}
        className={`flex size-[30px] shrink-0 items-center justify-center rounded-control text-fg-muted hover:bg-primary-tint hover:text-primary ${TRANSITION} ${FOCUS_RING}`}
      >
        <Glyph aria-hidden="true" focusable="false" className="size-4" />
      </button>
    </div>
  );
}

/** `groups` chỉ truyền ở thanh bên: dải biểu tượng và ngăn kéo di động luôn hiện đủ mọi mục, không gập. */
function NavList({ items, collapsed, counts, onNavigate, groups }: { items: MenuItem[]; collapsed: boolean; counts: NavCounts | null; onNavigate?: () => void; groups?: ReturnType<typeof useGroupCollapse> }) {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const sections = groupMenu(items);
  const navId = useId();
  const keys = sections.map((s) => s.group);
  const currentGroup = sections.find((s) => s.items.some((m) => isActivePath(m.to, pathname)))?.group ?? null;
  return (
    <nav id={navId} aria-label={t.layout.mainMenu} className={`relative flex flex-col gap-1 py-2 ${collapsed ? 'px-1' : 'px-2'}`}>
      {/* Chỉ ở thanh bên đầy đủ (dải biểu tượng, thanh ẩn, ngăn kéo không có nhóm gập được); dưới 2 nhóm thì không có gì để thu gọn. */}
      {!collapsed && groups && sections.length > 1 && (
        <MenuHeading action={groupsAction(keys, groups.collapsedGroups, currentGroup)} controls={navId} onToggle={() => groups.onToggleAll(keys, currentGroup)} />
      )}
      {sections.map((s, i) => {
        const title = t.layout.groups[s.group];
        const links = s.items.map((m) => {
            const label = t.layout.menu[m.label];
            const active = isActivePath(m.to, pathname);
            const badge = navBadgeOf(m, counts);
            const badgeText = badge ? t.layout.navCount[badge.key](badge.text) : null;
            return (
              <NavLink
                key={m.to}
                to={m.to}
                end={m.to === '/'}
                onClick={onNavigate}
                // Thu gọn: không còn chữ nên tên truy cập và gợi ý nằm ở aria-label/title (AC-ALL-07.3, .8).
                aria-label={collapsed ? (badgeText ? `${label}, ${badgeText}` : label) : undefined}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? (badgeText ? `${label}: ${badgeText}` : label) : undefined}
                className={
                  collapsed
                    ? // Dải biểu tượng (AC-LAY-01.3): ô bo góc 45×42 (rounded-md: AC-ALL-06.21 cấm bo lớn), mục chọn = nền nhạt + biểu tượng màu nhấn (primary), không còn vạch/điểm nhấn.
                      `relative flex h-[42px] w-[45px] items-center justify-center self-center rounded-md ${TRANSITION} ${FOCUS_RING} ${
                        active ? 'bg-primary text-primary-fg shadow-card' : 'text-fg hover:bg-surface-muted hover:text-primary'
                      }`
                    : `relative flex min-h-10 items-center gap-3 rounded-control px-3 text-sm ${TRANSITION} ${FOCUS_RING} ${
                        active ? 'bg-primary font-semibold text-primary-fg shadow-card' : 'text-fg hover:bg-surface-muted hover:text-primary'
                      }`
                }
              >
                {/* Mục đang chọn: nền xanh đặc `primary`, chữ `primary-fg`, đậm hơn mục thường (AC-ALL-07.7, sửa 18/11/2026: bỏ vạch đỏ vì đỏ trên nền xanh đặc khó nhìn); khác mục thường không chỉ ở màu. */}
                <Icon name={m.icon} />
                {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
                {/* Số đếm: mở rộng = chip cạnh nhãn (chữ số ẩn với trình đọc, thay bằng câu đầy đủ); thu gọn = chấm nhỏ ở góc biểu tượng (AC-LAY-09.7). Số 0 không có chip (AC-LAY-09.5). */}
                {badge && !collapsed && (
                  <span data-nav-count={badge.key} title={badgeText ?? undefined} className={`shrink-0 whitespace-nowrap rounded-chip px-1.5 text-[11px] font-bold leading-5 ${countChipClass(badge.key, active)}`}>
                    <span aria-hidden="true">{badge.text}</span>
                    <span className="sr-only">{badgeText}</span>
                  </span>
                )}
                {badge && collapsed && (
                  <span
                    data-nav-dot={badge.key}
                    aria-hidden="true"
                    className={`absolute right-1.5 top-1.5 size-2.5 rounded-pill ring-2 ${active ? 'ring-primary' : 'ring-surface'} ${badge.key === 'positionCritical' ? 'bg-danger' : 'bg-highlight'}`}
                  />
                )}
              </NavLink>
            );
        });
        if (!collapsed && groups) {
          return (
            <NavGroup
              key={s.group}
              title={title}
              open={isGroupOpen(s.group, groups.collapsedGroups)}
              current={s.items.some((m) => isActivePath(m.to, pathname))}
              badges={groupBadges(s.items, counts)}
              onToggle={() => groups.onToggleGroup(s.group)}
            >
              {links}
            </NavGroup>
          );
        }
        return (
          <div key={s.group} className="flex flex-col gap-0.5">
            {collapsed ? i > 0 && <hr className="mx-2 my-1 border-line" /> : <p className="px-3 pb-1 pt-3 text-[11px] font-bold uppercase tracking-widest text-fg-muted">{title}</p>}
            {links}
          </div>
        );
      })}
    </nav>
  );
}

/** Khối thương hiệu đầu thanh bên (AC-LAY-02.3): cao bằng thanh trên, kẻ dưới. Đầy đủ = logo ngang + tên; dải biểu tượng = chỉ logo đứng thu nhỏ. */
export function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  const { t } = useI18n();
  return (
    <div className={`flex h-[52px] shrink-0 items-center border-b border-line ${collapsed ? 'justify-center' : 'gap-2 px-3'}`}>
      {collapsed ? (
        <BrandLogo variant="vertical" height={36} />
      ) : (
        <>
          <BrandLogo height={28} />
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-base font-bold tracking-tight text-fg">{t.common.appName}</span>
            <span className="truncate text-[11px] font-semibold text-primary" title={t.common.brandSubtitle}>
              {t.common.brandSubtitle}
            </span>
          </span>
        </>
      )}
    </div>
  );
}

/** Nhãn của nút ở thanh trên: nói việc SẼ xảy ra khi bấm (full → thu gọn, rail → ẩn, hidden → hiện). */
export function sidebarToggleLabel(mode: SidebarMode, t: { toRail: string; hide: string; show: string }): string {
  return mode === 'full' ? t.toRail : mode === 'rail' ? t.hide : t.show;
}

/** Nút xoay vòng 3 trạng thái, đặt ở thanh trên (AC-LAY-01.1). `aria-expanded` = thanh bên đang mở đầy đủ. */
export function SidebarToggle({ mode, onToggle, className }: { mode: SidebarMode; onToggle: () => void; className: string }) {
  const { t } = useI18n();
  const label = sidebarToggleLabel(mode, t.layout.sidebar);
  return (
    <button type="button" onClick={onToggle} aria-label={label} title={label} aria-expanded={mode === 'full'} aria-controls={SIDEBAR_ID} className={className}>
      <Icon name={mode === 'hidden' ? 'panelLeftOpen' : 'panelLeftClose'} />
    </button>
  );
}

/**
 * Sidebar cố định từ 768px, ba trạng thái do AppLayout quyết: full (rộng 256px), rail (80px, chỉ biểu tượng), hidden (rộng 0, không nhận tiêu điểm).
 * Bề rộng chuyển 200ms (tắt khi người dùng chọn giảm chuyển động). Khung luôn có mặt trong DOM để `aria-controls` của nút luôn trỏ đúng.
 */
export function Sidebar({ items, mode, counts = null }: { items: MenuItem[]; mode: SidebarMode; counts?: NavCounts | null }) {
  const width = mode === 'full' ? 'w-64' : mode === 'rail' ? 'w-20' : 'w-0';
  const groups = useGroupCollapse();
  return (
    <aside
      id={SIDEBAR_ID}
      inert={mode === 'hidden'}
      className={`sticky top-0 flex h-dvh shrink-0 flex-col self-start overflow-clip bg-surface transition-[width] duration-200 ease-in-out motion-reduce:transition-none ${width} ${
        mode === 'hidden' ? '' : 'border-r border-line'
      }`}
    >
      {/* AC-LAY-03.1: chính `aside` dính đỉnh và cao đúng khung nhìn; `sticky` không đặt ở phần tử con. `overflow-clip` (không phải `hidden`): khung trong rộng hơn
          lòng `aside` đúng 1px viền, với `hidden` thì bấm vào mục làm khung tự trượt ngang theo tiêu điểm (AC-ALL-07.25).
          Danh sách mục cuộn DỌC trong khung khi không đủ chỗ (AC-ALL-07.11, AC-LAY-03.2). Bề rộng cố định theo trạng thái để nhãn không xuống dòng lúc đang co. */}
      <div className={`flex h-full min-h-0 flex-col ${mode === 'full' ? 'w-64' : 'w-20'}`}>
        <SidebarBrand collapsed={mode !== 'full'} />
        <div className={`${SCROLL_AREA} ${mode === 'full' ? '[scrollbar-gutter:stable]' : '[scrollbar-gutter:stable_both-edges]'}`}>
          <NavList items={items} collapsed={mode !== 'full'} counts={counts} groups={groups} />
        </div>
        {/* Chân thanh bên: một hàng hai công tắc giao diện và ngôn ngữ (AC-ALL-07.27). Dải biểu tượng chỉ rộng 80px nên hai nút xếp dọc. */}
        <div className={`shrink-0 border-t border-line p-2 ${mode === 'full' ? FOOTER_GUTTER : 'flex justify-center'}`}>
          <UtilityCluster vertical={mode !== 'full'} />
        </div>
      </div>
    </aside>
  );
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** Ngăn kéo cho màn hẹp. Gỡ khỏi DOM khi đóng; trả tiêu điểm về `returnFocusRef` (nút menu) khi đóng. */
export function NavDrawer({
  items,
  counts = null,
  onClose,
  returnFocusRef,
}: {
  items: MenuItem[];
  counts?: NavCounts | null;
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
    <div className="fixed inset-0 z-50 md:hidden">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-overlay" />
      <div
        ref={panelRef}
        id={DRAWER_ID}
        role="dialog"
        aria-modal="true"
        aria-label={t.layout.mainMenu}
        className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-line-strong bg-surface"
      >
        <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-line px-3">
          <div className="flex min-w-0 items-center gap-2">
            <BrandLogo height={24} />
            <span className="min-w-0 truncate text-sm font-bold text-fg">{t.common.appName}</span>
          </div>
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
        <div className={`${SCROLL_AREA} [scrollbar-gutter:stable]`}>
          <NavList items={items} collapsed={false} counts={counts} />
        </div>
        <div className={`shrink-0 border-t border-line p-2 ${FOOTER_GUTTER}`}>
          <UtilityCluster />
        </div>
      </div>
    </div>
  );
}
