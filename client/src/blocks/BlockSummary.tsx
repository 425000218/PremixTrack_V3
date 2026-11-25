// Ba thẻ tóm tắt và chip lọc trạng thái của màn Tồn bị khóa (AC-LOC-02.9 → .12). Số do GET /blocks/summary (server đếm và cộng theo bộ lọc
// nhà máy, tìm kiếm và phạm vi nhà máy của người dùng, G3, G5); giao diện chỉ hiển thị. Thẻ dùng StatCard; vì StatCard cố định màu chip biểu tượng
// nên màu cảnh báo / thành công được đặt ở khung bọc bằng token (`warning-soft`, `success-soft`), không sửa StatCard dùng chung.
import { Lock, LockOpen, Weight } from 'lucide-react';
import { useI18n } from '../i18n';
import { StatCard } from '../ui/StatCard';
import { FOCUS_RING } from '../ui/styles';
import type { BlockSummary } from './blocksApi';
import { STATUS_FILTERS, statusAfterCardClick, type StatusFilter } from './blockStatusFilter';

const TONE = {
  neutral: '',
  warning: '[&_span.inline-flex]:bg-warning-soft [&_span.inline-flex]:text-warning-soft-fg',
  success: '[&_span.inline-flex]:bg-success-soft [&_span.inline-flex]:text-success-soft-fg',
} as const;

export function BlockSummaryCards({
  summary,
  failed,
  status,
  onStatusChange,
}: {
  /** null = chưa tải xong hoặc lỗi: thẻ hiện "—", không đoán số. */
  summary: BlockSummary | null;
  failed: boolean;
  status: string;
  onStatusChange: (next: StatusFilter) => void;
}) {
  const { t, fmt } = useI18n();
  const s = t.blocks.summary;
  const dash = '—';
  const card = (key: 'ACTIVE' | 'RELEASED', tone: keyof typeof TONE, node: React.ReactNode) => (
    <button
      type="button"
      key={key}
      data-block-card={key}
      aria-pressed={status === key}
      onClick={() => onStatusChange(statusAfterCardClick(status, key))}
      className={`rounded-card text-left ${TONE[tone]} ${FOCUS_RING} ${status === key ? 'ring-2 ring-primary' : ''}`}
    >
      {node}
    </button>
  );
  return (
    <div role="group" aria-label={s.group} data-testid="blocks-summary" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
      {card('ACTIVE', 'warning', <StatCard icon={Lock} label={s.active} value={summary ? s.activeValue(fmt.int(summary.activeCount)) : dash} />)}
      <div data-block-card="ACTIVE_KG" className={`rounded-card ${TONE.warning}`}>
        <StatCard icon={Weight} label={s.activeKg} value={summary ? s.activeKgValue(fmt.dec(summary.activeKg, 3)) : dash} hint={failed ? s.failed : undefined} />
      </div>
      {card('RELEASED', 'success', <StatCard icon={LockOpen} label={s.released} value={summary ? s.releasedValue(fmt.int(summary.releasedCount)) : dash} />)}
    </div>
  );
}

/** Chip lọc trạng thái: nhóm nút chọn một (radiogroup), thay ô chọn "Trạng thái" cũ, cùng một giá trị `status` gửi lên API. */
export function BlockStatusChips({ status, onStatusChange }: { status: string; onStatusChange: (next: StatusFilter) => void }) {
  const { t } = useI18n();
  const label = (v: StatusFilter) => (v === '' ? t.blocks.all : v === 'ACTIVE' ? t.blocks.summary.active : t.blocks.summary.released);
  return (
    <div role="radiogroup" aria-label={t.blocks.statusChips} className="flex flex-col gap-1 text-xs">
      <span aria-hidden="true">{t.blocks.filter.status}</span>
      <div className="flex flex-wrap gap-1">
        {STATUS_FILTERS.map((v) => (
          <button
            key={v || 'ALL'}
            type="button"
            role="radio"
            aria-checked={status === v}
            data-status-chip={v || 'ALL'}
            onClick={() => onStatusChange(v)}
            className={`rounded-chip border px-3 py-1 text-sm max-md:min-h-10 ${FOCUS_RING} ${status === v ? 'border-primary bg-primary text-primary-fg' : 'border-line-strong bg-surface text-fg hover:bg-primary-tint'}`}
          >
            {label(v)}
          </button>
        ))}
      </div>
    </div>
  );
}
