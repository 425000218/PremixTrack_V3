// Hiển thị cột Chi tiết của nhật ký theo khóa JSON đã chốt ở BR-53: {"old":{…},"new":{…}} (sửa, khóa, mở khóa),
// {"changedCells","oldTotalKg","newTotalKg"} (lưu kế hoạch giao), {"added":[…],"removed":[…]} (đổi quyền).
// Chi tiết không phải JSON (các hành động cũ ghi chữ thường) hiện nguyên văn.
import type { ReactNode } from 'react';
import { useI18n } from '../i18n';

function parse(detail: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(detail);
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

const show = (v: unknown): string => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

function Chips({ items, tone }: { items: unknown[]; tone: 'add' | 'remove' }) {
  const { t } = useI18n();
  if (items.length === 0) return <span className="text-slate-500 dark:text-slate-400">{t.audit.detail.empty}</span>;
  const cls = tone === 'add' ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-50 text-red-800 dark:bg-red-900/30 dark:text-red-300';
  return (
    <span className="flex flex-wrap gap-1">
      {items.map((x) => (
        <code key={String(x)} className={`rounded px-1.5 py-0.5 text-xs ${cls}`}>
          {String(x)}
        </code>
      ))}
    </span>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-2 border-t border-slate-100 py-1.5 text-sm first:border-0 dark:border-slate-800">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}

/** Bảng cũ → mới theo từng trường của `old` và `new` (một bên có thể null). */
function OldNew({ oldValue, newValue }: { oldValue: unknown; newValue: unknown }) {
  const asObj = (v: unknown): Record<string, unknown> => (v !== null && typeof v === 'object' ? (v as Record<string, unknown>) : {});
  const { t } = useI18n();
  const o = asObj(oldValue);
  const n = asObj(newValue);
  const keys = [...new Set([...Object.keys(o), ...Object.keys(n)])];
  return (
    <table className="w-full text-left text-sm">
      <thead className="text-slate-500 dark:text-slate-400">
        <tr>
          <th className="py-1 font-medium">{t.audit.detail.field}</th>
          <th className="py-1 font-medium">{t.audit.detail.old}</th>
          <th className="py-1 font-medium">{t.audit.detail.new}</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => {
          const changed = show(o[k]) !== show(n[k]);
          return (
            <tr key={k} className="border-t border-slate-100 dark:border-slate-800">
              <td className="py-1 pr-2">
                <code className="text-xs">{k}</code>
              </td>
              <td className="py-1 pr-2">{oldValue === null ? <span className="text-slate-400">{t.audit.detail.notYet}</span> : show(o[k])}</td>
              <td className={`py-1 ${changed ? 'font-semibold' : ''}`}>{show(n[k])}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function AuditDetail({ detail }: { detail: string | null }) {
  const { t, fmt } = useI18n();
  if (!detail) return <p className="text-sm text-slate-500 dark:text-slate-400">{t.audit.detail.none}</p>;
  const fieldLabel: Record<string, string> = {
    added: t.audit.detail.added,
    removed: t.audit.detail.removed,
    changedCells: t.audit.detail.changedCells,
    oldTotalKg: t.audit.detail.oldTotalKg,
    newTotalKg: t.audit.detail.newTotalKg,
  };
  const data = parse(detail);
  if (!data) return <p className="whitespace-pre-wrap break-words text-sm">{detail}</p>;

  const hasOldNew = 'old' in data || 'new' in data;
  const rest = Object.entries(data).filter(([k]) => !(hasOldNew && (k === 'old' || k === 'new')));
  return (
    <dl>
      {hasOldNew && (
        <Row label={t.audit.detail.oldNew}>
          <OldNew oldValue={data.old} newValue={data.new} />
        </Row>
      )}
      {rest.map(([k, v]) => (
        <Row key={k} label={fieldLabel[k] ?? k}>
          {Array.isArray(v) ? <Chips items={v} tone={k === 'removed' ? 'remove' : 'add'} /> : typeof v === 'number' ? fmt.dec(v, 3) : show(v)}
        </Row>
      ))}
    </dl>
  );
}
