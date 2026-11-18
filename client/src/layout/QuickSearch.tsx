// Ô "Tìm nhanh màn hình" ở thanh trên (US-LAY-07, AC-LAY-07.1 → .8; theo QuickSearch.tsx của bản FE). Gõ để lọc màn hình người dùng được phép, Enter mở, Esc đóng, Ctrl K / ⌘K đưa con trỏ vào ô.
// Từ 1024px là ô 256px; dưới đó là nút biểu tượng mở ô phủ lên hàng breadcrumb. Mẫu ARIA combobox (aria-activedescendant). Không API, không kho trình duyệt (AC-LAY-07.8).
// Màu và bo viền chỉ qua token. Không mở khi có hộp thoại hoặc ngăn kéo đang mở (modalStack).
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n';
import { MESSAGES } from '../i18n/dictionary';
import { stack } from '../ui/modalStack';
import type { MenuItem } from './menu';
import { Icon } from './navIcons';
import { buildQuickEntries, filterQuickEntries, isQuickSearchKey, stepActive } from './quickSearchLogic';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';
const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform);

/** blocked: ngăn kéo menu đang mở (hộp thoại và khung trượt đã nằm ở modalStack). */
export function QuickSearch({ items, wide, blocked = false }: { items: MenuItem[]; wide: boolean; blocked?: boolean }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const uid = useId();
  const listId = `${uid}-list`;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [expanded, setExpanded] = useState(false); // dưới 1024px: ô đã bung ra chưa
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const entries = useMemo(() => buildQuickEntries(items, MESSAGES.vi, MESSAGES.en), [items]);
  const results = useMemo(() => filterQuickEntries(entries, query), [entries, query]);
  const showField = wide || expanded;
  const optionId = (i: number) => `${uid}-opt-${i}`;

  useEffect(() => setActive(0), [query]);

  function close(restoreFocus: boolean) {
    setOpen(false);
    setExpanded(false);
    setQuery('');
    // Dưới 1024px nút biểu tượng vừa được vẽ lại (ô thu về nút), nên trả tiêu điểm ở lần vẽ kế.
    if (restoreFocus) window.setTimeout(() => (buttonRef.current ?? openerRef.current)?.focus(), 0);
  }

  function focusField() {
    openerRef.current = document.activeElement instanceof HTMLElement && document.activeElement !== inputRef.current ? document.activeElement : openerRef.current;
    setExpanded(true);
    setOpen(true);
    // Ô chỉ có trong DOM sau khi bung (dưới 1024px), nên focus ở lần vẽ kế.
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }

  // Ctrl K / ⌘K ở bất kỳ màn nào; không mở khi có hộp thoại hoặc ngăn kéo (AC-LAY-07.2).
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  const focusRef = useRef(focusField);
  focusRef.current = focusField;
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!isQuickSearchKey(e)) return;
      e.preventDefault();
      if (stack.size() > 0 || blockedRef.current) return;
      focusRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) close(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Mục đang chọn luôn nằm trong vùng nhìn của danh sách cuộn.
  useEffect(() => {
    if (open) document.getElementById(optionId(active))?.scrollIntoView({ block: 'nearest' });
  }, [active, open, results.length]);

  function choose(to: string) {
    close(false);
    inputRef.current?.blur();
    navigate(to);
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) setOpen(true);
      setActive((a) => Math.max(0, stepActive(a, e.key === 'ArrowDown' ? 1 : -1, results.length)));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const r = results[active];
      if (r) choose(r.to);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      close(true);
    }
  }

  const label = t.layout.quickSearch.label;
  const kbd = isMac ? '⌘K' : 'Ctrl K';

  return (
    <div ref={wrapRef} className={`flex items-center ${showField && !wide ? 'absolute inset-y-0 inset-x-0 z-10 bg-surface px-3' : 'relative'}`}>
      {!wide && !expanded && (
        <button
          ref={buttonRef}
          type="button"
          onClick={focusField}
          aria-label={t.layout.quickSearch.open}
          title={`${t.layout.quickSearch.open} (${kbd})`}
          className={`flex size-10 shrink-0 items-center justify-center rounded border border-line-strong text-fg hover:bg-surface-muted ${FOCUS_RING}`}
        >
          <Icon name="search" />
        </button>
      )}
      {showField && (
        <div className={`flex h-10 items-center gap-2 rounded border border-line-strong bg-surface px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40 ${wide ? 'w-64' : 'w-full'}`}>
          <Icon name="search" className="size-4 text-fg-muted" />
          <input
            ref={inputRef}
            type="search"
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && results[active] ? optionId(active) : undefined}
            aria-label={label}
            placeholder={t.layout.quickSearch.placeholder}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onKeyDown}
            className="min-w-0 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-fg-muted"
          />
          {wide && <kbd className="shrink-0 rounded-chip border border-line px-1.5 py-0.5 text-xs text-fg-muted">{kbd}</kbd>}
        </div>
      )}
      <p role="status" aria-live="polite" className="sr-only">
        {open ? (results.length === 0 ? t.layout.quickSearch.empty : t.layout.quickSearch.count(String(results.length))) : ''}
      </p>
      {open && showField && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t.layout.quickSearch.listLabel}
          className={`absolute top-full z-40 mt-1 max-h-96 w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-card border border-line-strong bg-surface-raised py-1 text-fg ${wide ? 'right-0' : 'left-3'}`}
        >
          {results.length === 0 && <li className="px-3 py-2 text-sm text-fg-muted">{t.layout.quickSearch.empty}</li>}
          {results.map((r, i) => {
            const on = i === active;
            return (
              <li
                key={r.to}
                id={optionId(i)}
                role="option"
                aria-selected={on}
                onMouseEnter={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(r.to)}
                className={`flex min-h-10 cursor-pointer items-center gap-3 px-3 py-2 text-sm ${on ? 'bg-primary-tint text-primary' : ''}`}
              >
                <Icon name={r.icon} className="size-4" />
                <span className="min-w-0 flex-1 truncate" title={t.layout.menu[r.label]}>
                  {t.layout.menu[r.label]}
                </span>
                <span className="shrink-0 text-xs text-fg-muted">{t.layout.groups[r.group]}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
