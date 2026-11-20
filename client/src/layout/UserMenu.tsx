// Menu người dùng ở thanh trên (AC-LAY-02.4, .5): avatar tròn chữ cái đầu (+ tên, vai trò khi đủ rộng) mở popover có "Tài khoản của tôi" (AC-LAY-02.8) → "Đổi mật khẩu" → "Tài liệu API" (chỉ khi có quyền, AC-LAY-02.6) → "Đăng xuất" (chữ đỏ, kẻ ngăn phía trên).
// Dưới 1024px cụm VI/EN + sáng/tối không đủ chỗ ở thanh trên nên nằm trong popover (`extra`). Đóng bằng Esc (trả tiêu điểm về nút) hoặc bấm ra ngoài.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { NavLink } from 'react-router-dom';
import { useI18n } from '../i18n';
import { Icon } from './navIcons';

/** Trang "Tài khoản của tôi": cùng đường dẫn với mục `home` trong MENU (không đổi route). */
const ACCOUNT_PATH = '/home';
const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

export interface UserMenuProps {
  fullName: string;
  roleName: string;
  /** Hiện tên + vai trò cạnh avatar (từ 1024px). */
  showText: boolean;
  onChangePassword: () => void;
  onLogout: () => void;
  /** Đường dẫn trang Tài liệu API; chỉ truyền khi người dùng có `api-docs.view` (không truyền = không hiện dòng). */
  apiDocsHref?: string;
  /** Nội dung chèn trên hai nút (cụm ngôn ngữ/chủ đề khi thanh trên không đủ chỗ). */
  extra?: ReactNode;
}

export function UserMenu({ fullName, roleName, showText, onChangePassword, onLogout, apiDocsHref, extra }: UserMenuProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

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

  const initial = fullName.trim().charAt(0).toUpperCase();
  const who = `${fullName} · ${roleName}`;
  const item = `flex min-h-10 w-full items-center rounded px-3 text-sm text-fg hover:bg-surface-muted ${FOCUS_RING}`;

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label={t.layout.account}
        title={who}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((v) => !v)}
        className={`flex min-h-10 items-center gap-2 rounded-card border border-line py-0.5 pl-1 hover:bg-surface-muted ${showText ? 'pr-2' : 'pr-1'} ${FOCUS_RING}`}
      >
        <span aria-hidden="true" className="flex size-8 shrink-0 items-center justify-center rounded-[50%] bg-accent text-sm font-bold text-accent-fg">
          {initial}
        </span>
        {showText && (
          <span className="flex min-w-0 max-w-48 flex-col text-left leading-tight">
            <span className="truncate text-sm font-medium text-fg">{fullName}</span>
            <span className="truncate text-xs text-fg-muted">{roleName}</span>
          </span>
        )}
        {showText && <Icon name="chevronDown" />}
      </button>
      {open && (
        <div id={menuId} className="absolute right-0 top-full z-40 mt-1 flex w-64 max-w-[calc(100vw-1.5rem)] flex-col gap-1 rounded-card border border-line-strong bg-surface p-2">
          <p className="break-words border-b border-line px-3 pb-2 pt-1 text-sm text-fg-muted">{who}</p>
          {extra && <div className="flex flex-wrap items-center gap-2 px-1 py-1">{extra}</div>}
          {/* NavLink tự đặt aria-current="page" khi đang ở /home (AC-LAY-02.8). */}
          <NavLink to={ACCOUNT_PATH} end onClick={() => setOpen(false)} className={`${item} gap-3`}>
            <Icon name="home" />
            {t.layout.menu.home}
          </NavLink>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onChangePassword();
            }}
            className={`${item} gap-3`}
          >
            <Icon name="key" />
            {t.layout.changePassword}
          </button>
          {apiDocsHref && (
            // Trang ngoài giao diện (Swagger): tab mới; nhãn nói rõ mở tab mới cho người dùng đọc màn hình (AC-LAY-02.6, AC-DOC-02.1).
            <a
              href={apiDocsHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              aria-label={`${t.layout.apiDocs} (${t.layout.opensInNewTab})`}
              title={t.layout.opensInNewTab}
              className={`${item} gap-3`}
            >
              <Icon name="apiDocs" />
              {t.layout.apiDocs}
            </a>
          )}
          <hr className="mx-1 my-0.5 border-line" />
          <button type="button" onClick={onLogout} className={`${item} gap-3 text-danger`}>
            {t.layout.logout}
          </button>
        </div>
      )}
    </div>
  );
}
