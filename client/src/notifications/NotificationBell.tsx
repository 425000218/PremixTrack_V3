// Chuông thông báo ở thanh trên (AC-LAY-06.16 → .19): icon Bell + huy hiệu số mục CHƯA XEM (ẩn khi 0, "9+" khi > 9); bấm mở bảng thả xuống theo mẫu UserMenu:
// Esc hoặc bấm ra ngoài thì đóng; mở thì focus vào bảng, đóng bằng Esc/nút thì trả focus về nút. Từ dưới 768px bảng trải gần hết bề ngang màn (fixed) để không tràn lề trái.
// Mỗi mục: icon mức (cảnh báo / thông tin / việc chưa xong), tiêu đề, nguồn · giờ, tùy chọn "Xem danh sách" (bung chi tiết ngay trong bảng) hoặc liên kết sang màn, và nút xóa.
import { AlertTriangle, Bell, ClipboardList, Info, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useI18n } from '../i18n';
import { FOCUS_RING, TRANSITION } from '../ui/styles';
import { badgeLabel, unseenCount, type NotificationLevel } from './notificationLogic';
import { useNotify, useNotifyState, type Text } from './NotificationProvider';

const ICON_BUTTON = `relative flex size-10 shrink-0 items-center justify-center rounded border border-line-strong text-fg hover:bg-surface-muted ${FOCUS_RING}`;
const LEVEL_ICON: Record<NotificationLevel, { icon: ReactNode; tone: string }> = {
  warn: { icon: <AlertTriangle className="size-4" aria-hidden="true" />, tone: 'text-warning' },
  info: { icon: <Info className="size-4" aria-hidden="true" />, tone: 'text-info' },
  todo: { icon: <ClipboardList className="size-4" aria-hidden="true" />, tone: 'text-primary' },
};

export function NotificationBell() {
  const { t, fmt } = useI18n();
  const { user } = useAuth();
  const n = t.layout.notify;
  const notify = useNotify();
  const { items, mark, markAll, openRequest, clearOpenRequest } = useNotifyState();
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const unseen = unseenCount(items);
  const badge = badgeLabel(unseen);
  const text = (x: Text) => (typeof x === 'function' ? x(t) : x);

  // Nút "Xem danh sách" của thông báo nổi: mở bảng và bung mục tương ứng.
  useEffect(() => {
    if (!openRequest) return;
    setOpen(true);
    if (openRequest.key) {
      setExpanded(openRequest.key);
      mark(openRequest.key);
    }
    clearOpenRequest();
  }, [openRequest, mark, clearOpenRequest]);

  // Mở thì đưa focus vào bảng (bảng tabIndex=-1 để nhận focus mà không thêm điểm dừng Tab).
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const small = `inline-flex min-h-8 items-center rounded-control border border-line-strong px-2 text-xs font-medium text-fg hover:bg-surface-muted ${TRANSITION} ${FOCUS_RING}`;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={n.button(unseen)}
        title={n.title}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className={ICON_BUTTON}
      >
        <Bell className="size-5" aria-hidden="true" />
        {badge && (
          <span data-notify-badge className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-pill bg-accent px-1 text-[10px] font-bold leading-none text-accent-fg">
            {badge}
          </span>
        )}
      </button>
      {open && (
        <div
          id={panelId}
          ref={panelRef}
          tabIndex={-1}
          role="region"
          aria-label={n.title}
          className={`z-40 flex max-h-[min(32rem,calc(100vh-5rem))] flex-col rounded-card border border-line-strong bg-surface shadow-lift outline-none max-md:fixed max-md:inset-x-3 max-md:top-(--topbar-h) md:absolute md:right-0 md:top-full md:mt-1 md:w-96`}
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-3 py-2">
            <h2 className="text-sm font-semibold text-fg">{n.title}</h2>
            <button type="button" disabled={unseen === 0} onClick={markAll} className={`${small} disabled:cursor-not-allowed disabled:opacity-50`}>
              {n.markAllSeen}
            </button>
          </div>
          {items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-fg-muted">{n.empty}</p>
          ) : (
            <ul className="relative min-h-0 flex-1 divide-y divide-line overflow-y-auto">
              {items.map((it) => {
                const { icon, tone } = LEVEL_ICON[it.level];
                const p = it.payload;
                const isOpen = expanded === it.key;
                const detailsId = `${panelId}-${it.key.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
                return (
                  <li key={it.key} data-notify-item={it.key} data-seen={it.seen} className={`flex gap-2 px-3 py-2.5 ${it.seen ? '' : 'bg-primary-soft'}`}>
                    <span className={`mt-0.5 shrink-0 ${tone}`} title={n.level[it.level]}>
                      {icon}
                      <span className="sr-only">{n.level[it.level]}</span>
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className={`break-words text-sm text-fg ${it.seen ? '' : 'font-semibold'}`}>{text(p.title)}</p>
                      <p className="text-xs text-fg-muted">
                        {text(p.source)} · {fmt.dateTime(new Date(it.at), user?.timeZone ?? '')}
                        {!it.seen && <span className="ml-1.5 rounded-chip bg-highlight px-1.5 py-0.5 font-semibold text-highlight-fg">{n.unseen}</span>}
                      </p>
                      {(p.details?.length || p.link) && (
                        <div className="mt-1.5 flex flex-wrap gap-2">
                          {p.details && p.details.length > 0 && (
                            <button
                              type="button"
                              aria-expanded={isOpen}
                              aria-controls={detailsId}
                              onClick={() => {
                                setExpanded(isOpen ? null : it.key);
                                if (!isOpen) mark(it.key);
                              }}
                              className={small}
                            >
                              {isOpen ? n.collapse : n.viewList}
                            </button>
                          )}
                          {p.link && (
                            <NavLink to={p.link.to} onClick={() => setOpen(false)} className={small}>
                              {text(p.link.label)}
                            </NavLink>
                          )}
                        </div>
                      )}
                      {isOpen && p.details && (
                        <ul id={detailsId} tabIndex={0} className="mt-2 max-h-48 list-disc space-y-1 overflow-y-auto pl-5 pr-2 text-xs text-fg">
                          {p.details.map((d, i) => (
                            <li key={i}>
                              {d.badge && <span className="mr-1 rounded-chip bg-highlight px-1.5 py-0.5 font-semibold text-highlight-fg">{text(d.badge)}</span>}
                              {text(d.text)}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={n.remove(text(p.title))}
                      title={n.removeShort}
                      onClick={() => notify.remove(it.key)}
                      className={`-mr-1 size-8 shrink-0 self-start rounded-control text-fg-muted hover:bg-surface-muted hover:text-fg ${FOCUS_RING}`}
                    >
                      <X className="mx-auto size-4" aria-hidden="true" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
