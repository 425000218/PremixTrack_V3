// Chi tiết một dòng nhật ký: danh sách "trường: giá trị trước → giá trị sau", mỗi trường một dòng (AC-ADM-03.5 → .7, UI-7).
// Việc tách dữ liệu và ẩn khóa nhạy cảm ở auditDetailLogic.ts. Chi tiết không đọc được thành đối tượng JSON hiện nguyên văn.
// Hơn 3 dòng thì phần sau gập bằng `.collapse-grid`, mở bằng nút "Xem thêm (n)".
import { useId, useState } from 'react';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { useCollapseMotion } from '../ui/useCollapseMotion';
import { parseAuditDetail, TOTAL_KG_KEY, VISIBLE_ROWS, type ChangeRow } from './auditDetailLogic';

type Side = 'before' | 'after';

function Chips({ items, side }: { items: unknown[]; side: Side }) {
  const { t } = useI18n();
  if (items.length === 0) return <span className="text-fg-muted">{t.audit.detail.empty}</span>;
  const cls = side === 'after' ? 'bg-success-soft text-success-soft-fg' : 'bg-danger-soft text-danger-soft-fg line-through';
  return (
    <span className="inline-flex flex-wrap gap-1">
      {items.map((x, i) => (
        <code key={i} className={`rounded-chip px-1.5 py-0.5 text-xs ${cls}`}>
          {typeof x === 'object' ? JSON.stringify(x) : String(x)}
        </code>
      ))}
    </span>
  );
}

function Value({ value, side, formatNumber }: { value: unknown; side: Side; formatNumber: boolean }) {
  const { fmt } = useI18n();
  if (Array.isArray(value)) return <Chips items={value} side={side} />;
  if (value === null || value === undefined) return <>—</>;
  if (typeof value === 'object') return <code className="text-xs">{JSON.stringify(value)}</code>;
  // Chỉ số tóm tắt ngoài old/new mới định dạng theo ngôn ngữ (như trước); giá trị cột CSDL giữ đúng như server ghi.
  return <>{formatNumber && typeof value === 'number' ? fmt.dec(value, 3) : String(value)}</>;
}

const FIELD_LABEL_KEYS = ['added', 'removed', 'changedCells', 'oldTotalKg', 'newTotalKg', TOTAL_KG_KEY] as const;

function Change({ row, formatNumber }: { row: ChangeRow; formatNumber: boolean }) {
  const { t } = useI18n();
  const labelKey = formatNumber ? FIELD_LABEL_KEYS.find((k) => k === row.key) : undefined;
  const hasBefore = 'before' in row;
  const hasAfter = 'after' in row;
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 border-b border-line py-1.5 text-sm">
      <span className="text-fg-muted">{labelKey ? t.audit.detail[labelKey] : <code className="text-xs">{row.key}</code>}:</span>
      {hasBefore && (
        <del className="min-w-0 break-words text-fg-muted">
          <span className="sr-only">{t.audit.detail.old} </span>
          <Value value={row.before} side="before" formatNumber={formatNumber} />
        </del>
      )}
      {hasBefore && hasAfter && (
        <span aria-hidden="true" className="text-fg-muted">
          →
        </span>
      )}
      {hasAfter &&
        (row.same ? (
          <span className="min-w-0 break-words">
            <Value value={row.after} side="after" formatNumber={formatNumber} />
          </span>
        ) : (
          <ins className="min-w-0 break-words font-semibold no-underline">
            <span className="sr-only">{t.audit.detail.new} </span>
            <Value value={row.after} side="after" formatNumber={formatNumber} />
          </ins>
        ))}
    </li>
  );
}

function ChangeList({ rows, topLevelKeys }: { rows: ChangeRow[]; topLevelKeys: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const moving = useCollapseMotion(open);
  const restId = useId();
  const rest = rows.slice(VISIBLE_ROWS);
  const render = (list: ChangeRow[]) => list.map((row) => <Change key={row.key} row={row} formatNumber={topLevelKeys} />);
  return (
    <div className="flex flex-col items-start">
      <ul className="m-0 w-full list-none p-0">{render(rows.slice(0, VISIBLE_ROWS))}</ul>
      {rest.length > 0 && (
        <>
          <div className="collapse-grid w-full" data-collapsed={!open || undefined} data-moving={moving || undefined}>
            <ul id={restId} className="m-0 list-none p-0" hidden={!open && !moving}>
              {render(rest)}
            </ul>
          </div>
          <Button size="sm" className="mt-2" aria-expanded={open} aria-controls={restId} onClick={() => setOpen((v) => !v)}>
            {open ? t.audit.detail.showLess : t.audit.detail.showMore(rest.length)}
          </Button>
        </>
      )}
    </div>
  );
}

/** Khóa tóm tắt của BR-53 nằm ngoài old/new: chỉ khi chi tiết không có old/new mới dịch nhãn (tránh trùng tên cột CSDL). */
function isSummary(rows: ChangeRow[]): boolean {
  return rows.every((r) => FIELD_LABEL_KEYS.some((k) => k === r.key));
}

export function AuditDetail({ detail }: { detail: string | null }) {
  const { t } = useI18n();
  const none = <p className="text-sm text-fg-muted">{t.audit.detail.none}</p>;
  if (!detail) return none;
  const parsed = parseAuditDetail(detail);
  if (parsed.kind === 'text') {
    return <pre className="m-0 whitespace-pre-wrap break-words rounded-control bg-surface-muted p-3 font-mono text-xs">{parsed.text}</pre>;
  }
  if (parsed.rows.length === 0) return none;
  return <ChangeList rows={parsed.rows} topLevelKeys={isSummary(parsed.rows)} />;
}
