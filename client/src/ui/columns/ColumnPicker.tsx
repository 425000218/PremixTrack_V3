// Bộ chọn cột của bảng (AC-POS-01.6): nút "Cột 9/13" mở panel liệt kê mọi cột với ô hiện/ẩn, đổi thứ tự bằng kéo-thả (HTML5 thuần)
// hoặc nút ↑ ↓ (bàn phím), hai bộ cột gợi sẵn, đặt lại mặc định. Cột cố định (Nhà máy, Mã NL…) luôn hiện; cột khóa (Mức…) không ẩn được.
// Logic đổi thứ tự/ẩn nằm ở columnPrefs.ts (hàm thuần); ở đây chỉ là giao diện. Panel: Esc đóng và trả focus về nút, bấm ra ngoài
// hoặc Tab ra khỏi panel thì đóng. Dưới 640px panel là tấm trượt sát đáy, không tràn màn hình.
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { useI18n } from '../../i18n';
import { Button } from '../Button';
import { BUTTON, FOCUS_RING } from '../styles';
import {
  activePreset,
  dropColumn,
  hasCustomCompact,
  inCompact,
  isCustomized,
  moveColumn,
  presetPrefs,
  resetCompact,
  sanitizePrefs,
  saveVisibleAsCompact,
  setInCompact,
  setVisible,
  visibleCount,
  type ColumnPrefs,
  type ColumnPreset,
  type ColumnSpec,
} from './columnPrefs';

export interface PickerColumn extends ColumnSpec {
  label: string;
}

interface Props {
  columns: readonly PickerColumn[];
  prefs: ColumnPrefs;
  onChange(next: ColumnPrefs): void;
  onReset(): void;
  /** Hướng mở panel: `up` khi nút nằm ở thanh dưới bảng (panel mở lên trên để không tràn khỏi trang). */
  placement?: 'down' | 'up';
}

const ICON_BTN = `inline-flex size-8 items-center justify-center rounded border border-line-strong bg-surface text-primary hover:bg-primary-tint aria-disabled:cursor-not-allowed aria-disabled:opacity-40 max-md:size-10 ${FOCUS_RING}`;

export function ColumnPicker({ columns, prefs, onChange, onReset, placement = 'down' }: Props) {
  const { t, fmt } = useI18n();
  const c = t.common.table.columns;
  const [open, setOpen] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const hintId = useId();

  const p = sanitizePrefs(prefs, columns);
  const byKey = new Map(columns.map((col) => [col.key, col]));
  const pinned = columns.filter((col) => col.pin !== undefined);
  const movable = p.order.map((k) => byKey.get(k)).filter((col): col is PickerColumn => col !== undefined);
  const shown = visibleCount(columns, p);
  const preset = activePreset(p, columns);

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  // Bấm ra ngoài đóng panel.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open]);

  // Mở panel thì đưa focus vào panel (đọc được tiêu đề), để Tab đi tiếp vào danh sách.
  useEffect(() => {
    if (open) panelRef.current?.focus();
  }, [open]);

  function move(key: string, delta: -1 | 1) {
    const next = moveColumn(p, columns, key, delta);
    if (next.order.join() === p.order.join()) return;
    onChange(next);
    const label = byKey.get(key)?.label ?? key;
    setAnnounce(c.moved(label, fmt.int(next.order.indexOf(key) + 1), fmt.int(next.order.length)));
  }

  function onDrop(e: DragEvent, toKey: string) {
    e.preventDefault();
    if (dragKey && dragKey !== toKey) {
      onChange(dropColumn(p, columns, dragKey, toKey));
      const label = byKey.get(dragKey)?.label ?? dragKey;
      const order = dropColumn(p, columns, dragKey, toKey).order;
      setAnnounce(c.moved(label, fmt.int(order.indexOf(dragKey) + 1), fmt.int(order.length)));
    }
    setDragKey(null);
    setOverKey(null);
  }

  const presetBtn = (id: ColumnPreset, label: string) => (
    <Button size="sm" variant={preset === id ? 'primary' : 'secondary'} aria-pressed={preset === id} onClick={() => onChange(presetPrefs(p, columns, id))}>
      {label}
    </Button>
  );

  return (
    <div ref={rootRef} className="relative ml-auto">
      <button
        ref={buttonRef}
        type="button"
        className={BUTTON}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="3" y="4" width="18" height="16" rx="1" />
          <path d="M9 4v16M15 4v16" />
        </svg>
        {c.buttonCount(fmt.int(shown), fmt.int(columns.length))}
      </button>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={c.title}
          aria-describedby={hintId}
          tabIndex={-1}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              close(true);
            }
          }}
          onBlur={(e) => {
            // Tab ra khỏi panel (focus sang chỗ không thuộc khối này) thì đóng, không trả focus để Tab đi tiếp tự nhiên.
            const next = e.relatedTarget as Node | null;
            if (next && rootRef.current && !rootRef.current.contains(next)) setOpen(false);
          }}
          className={`absolute right-0 z-40 flex max-h-[min(32rem,70vh)] w-96 max-w-[calc(100vw-2rem)] flex-col gap-3 overflow-y-auto rounded-card border border-line-strong bg-surface-raised p-3 text-sm text-fg outline-none max-sm:fixed max-sm:inset-x-4 max-sm:bottom-4 max-sm:top-auto max-sm:mt-0 max-sm:w-auto max-sm:max-w-none ${placement === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'}`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-semibold text-primary">{c.title}</h2>
              <p id={hintId} className="mt-1 text-xs text-fg-muted">
                {c.hint}
              </p>
            </div>
            <button type="button" className={`${ICON_BTN} shrink-0`} aria-label={t.common.close} onClick={() => close(true)}>
              <span aria-hidden="true">✕</span>
            </button>
          </div>

          <div role="group" aria-label={c.presets} className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-fg-muted">{c.presets}</span>
            {presetBtn('full', c.full)}
            {presetBtn('compact', c.compact)}
          </div>
          {/* Bộ Gọn tự chỉnh (AC-POS-01.46): ô "Gọn" ở từng dòng chọn cột thuộc bộ Gọn; hai nút dưới lưu cột đang hiện hoặc về mặc định. */}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => {
                onChange(saveVisibleAsCompact(p, columns));
                setAnnounce(c.compactSaved);
              }}
            >
              {c.saveCompact}
            </Button>
            <Button
              size="sm"
              disabled={!hasCustomCompact(p, columns)}
              onClick={() => {
                onChange(resetCompact(p, columns));
                setAnnounce(c.compactDefaulted);
              }}
            >
              {c.defaultCompact}
            </Button>
          </div>

          {pinned.length > 0 && (
            <section aria-label={c.pinnedGroup}>
              <h3 className="mb-1 text-xs font-medium text-fg-muted">{c.pinnedGroup}</h3>
              <ul className="flex flex-col gap-1">
                {pinned.map((col) => (
                  <li key={col.key} className="flex items-center gap-2 rounded-card border border-line px-2 py-1.5 text-fg-muted">
                    <input type="checkbox" className="size-4 accent-primary" checked disabled aria-label={c.toggleAria(col.label)} />
                    <span className="flex-1">{col.label}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-label={c.movableGroup}>
            <h3 className="mb-1 text-xs font-medium text-fg-muted">{c.movableGroup}</h3>
            <ul className="flex flex-col gap-1">
              {movable.map((col, i) => {
                const hidden = p.hidden.includes(col.key);
                const required = col.locked === true;
                return (
                  <li
                    key={col.key}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', col.key);
                      setDragKey(col.key);
                    }}
                    onDragOver={(e) => {
                      if (!dragKey) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (overKey !== col.key) setOverKey(col.key);
                    }}
                    onDrop={(e) => onDrop(e, col.key)}
                    onDragEnd={() => {
                      setDragKey(null);
                      setOverKey(null);
                    }}
                    className={`flex items-center gap-2 rounded border px-2 py-1.5 ${
                      overKey === col.key && dragKey !== col.key ? 'border-primary bg-primary-tint' : 'border-line'
                    } ${dragKey === col.key ? 'opacity-50' : ''}`}
                  >
                    <span aria-hidden="true" title={c.drag(col.label)} className="cursor-grab select-none px-1 text-fg-muted active:cursor-grabbing">
                      ⠿
                    </span>
                    <label className="flex min-h-6 flex-1 items-center gap-2 max-md:min-h-10">
                      <input
                        type="checkbox"
                        className={`size-4 accent-primary ${FOCUS_RING}`}
                        checked={!hidden}
                        disabled={required}
                        aria-label={c.toggleAria(col.label)}
                        onChange={(e) => onChange(setVisible(p, columns, col.key, e.target.checked))}
                      />
                      <span className={hidden ? 'text-fg-muted line-through' : ''}>{col.label}</span>
                      {required && <span className="ml-auto rounded-chip border border-line px-1 text-xs text-fg-muted">{c.required}</span>}
                    </label>
                    <label className="flex min-h-6 items-center gap-1 text-xs text-fg-muted max-md:min-h-10">
                      <input
                        type="checkbox"
                        className={`size-4 accent-primary ${FOCUS_RING}`}
                        checked={inCompact(p, columns, col.key)}
                        disabled={required}
                        aria-label={c.compactAria(col.label)}
                        onChange={(e) => onChange(setInCompact(p, columns, col.key, e.target.checked))}
                      />
                      {c.compactShort}
                    </label>
                    <button type="button" className={ICON_BTN} aria-label={c.moveUp(col.label)} aria-disabled={i === 0} onClick={() => move(col.key, -1)}>
                      <span aria-hidden="true">↑</span>
                    </button>
                    <button type="button" className={ICON_BTN} aria-label={c.moveDown(col.label)} aria-disabled={i === movable.length - 1} onClick={() => move(col.key, 1)}>
                      <span aria-hidden="true">↓</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          <div className="flex justify-end">
            <Button size="sm" disabled={!isCustomized(p, columns)} onClick={() => { onReset(); setAnnounce(c.reset); }}>
              {c.reset}
            </Button>
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {announce}
          </p>
        </div>
      )}
    </div>
  );
}
