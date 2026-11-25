// Bước trạng thái ngang của Đề nghị mua (AC-SUP-07.12 → .16): bản đầy đủ ở khung chi tiết, bản thu gọn (chấm nối) ở cột trạng thái của danh sách.
// Vị trí bước đến từ requestSteps(status) với trạng thái server trả (G3). Ngày chỉ hiện khi API có: bước "Đã gửi" lấy thời điểm tạo
// (đề nghị tạo ra đã ở SENT), bước "Đã có PO" lấy số PO khớp; API không trả ngày khớp/hủy/hết hạn nên không vẽ ngày cho các bước đó.
// Trạng thái luôn có chữ và hình riêng (✓, số, ✕, !), không chỉ dựa vào màu (AC-ALL-06.18). Màu chỉ qua token ngữ nghĩa nên đổi sáng/tối theo theme.
import { useDisplay } from '../position/positionUi';
import { CHIP_ICON, type ChipTone } from '../ui/StatusChip';
import type { PurchaseRequest, RequestStatus } from './purchaseRequestApi';
import { currentPosition, requestSteps, type RequestStep, type StepState } from './requestSteps';

/** Màu theo trạng thái bước; nhánh hủy dùng màu Nguy cấp, hết hạn dùng màu Cảnh báo. */
function nodeStyle(step: RequestStep): { circle: string; tone: ChipTone | null; text: string } {
  if (step.state === 'done') return { circle: 'border-success bg-success text-primary-fg', tone: 'success', text: 'text-fg' };
  if (step.state === 'current') return { circle: 'border-primary bg-primary text-primary-fg', tone: null, text: 'font-semibold text-primary' };
  if (step.state === 'ended') {
    return step.key === 'CANCELLED'
      ? { circle: 'border-danger bg-danger text-primary-fg', tone: 'danger', text: 'font-semibold text-danger-soft-fg' }
      : { circle: 'border-warning bg-warning text-primary-fg', tone: 'warning', text: 'font-semibold text-warning-soft-fg' };
  }
  return { circle: 'border-line-strong bg-surface-raised text-fg-muted', tone: null, text: 'text-fg-muted' };
}

function Glyph({ tone, number }: { tone: ChipTone | null; number: number }) {
  if (!tone) return <span aria-hidden="true" className="text-xs font-semibold leading-none">{number}</span>;
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      {/* success: chỉ lấy dấu ✓ (đường thứ hai), không vẽ vòng tròn bao ngoài */}
      {(tone === 'success' ? CHIP_ICON.success.slice(1) : CHIP_ICON[tone]).map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

/** Bản đầy đủ cho khung chi tiết. */
export function RequestStepper({ request: r }: { request: PurchaseRequest }) {
  const { t, dateTime } = useDisplay();
  const s = t.purchaseRequests.detail.steps;
  const steps = requestSteps(r.requestStatus);
  const sub = (k: RequestStatus): string | null => (k === 'SENT' ? `${dateTime(r.createdAt)} · ${s.createdBy(r.createdByName)}` : k === 'MATCHED' && r.matchedPoNumber ? s.poNo(r.matchedPoNumber) : null);
  return (
    <section aria-label={s.title} className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-primary">{s.title}</h3>
      <ol className="flex items-start">
        {steps.map((st, i) => {
          const style = nodeStyle(st);
          const detail = sub(st.key);
          return (
            <li key={st.key} aria-current={st.state === 'current' ? 'step' : undefined} className="relative flex min-w-0 flex-1 flex-col items-center gap-1 text-center">
              {i > 0 && <span aria-hidden="true" className={`absolute right-1/2 top-3 h-0.5 w-full -translate-y-1/2 ${st.state === 'upcoming' ? 'bg-line-strong' : st.state === 'ended' ? (st.key === 'CANCELLED' ? 'bg-danger' : 'bg-warning') : 'bg-success'}`} />}
              <span className={`relative z-10 flex size-6 items-center justify-center rounded-chip border-2 ${style.circle}`}>
                <Glyph tone={style.tone} number={i + 1} />
              </span>
              <span className={`text-sm ${style.text}`}>{s[st.key]}</span>
              <span className="text-xs text-fg-muted">{s[st.state satisfies StepState]}</span>
              {detail && <span className="max-w-full text-xs text-fg-muted [overflow-wrap:anywhere]">{detail}</span>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Bản thu gọn cho cột trạng thái: chấm nối, chấm hiện tại đậm; chữ trạng thái do nhãn đứng cạnh (StatusChip) đảm nhiệm. Không cao thêm dòng. */
export function RequestStepDots({ status }: { status: RequestStatus }) {
  const { t } = useDisplay();
  const s = t.purchaseRequests.detail.steps;
  const steps = requestSteps(status);
  return (
    <span role="img" aria-label={s.compactLabel(t.purchaseRequests.requestStatus[status], currentPosition(steps), steps.length)} className="inline-flex items-center">
      {steps.map((st, i) => {
        const { circle } = nodeStyle(st);
        return (
          <span key={st.key} aria-hidden="true" className="inline-flex items-center">
            {i > 0 && <span className={`h-0.5 w-2 ${st.state === 'upcoming' ? 'bg-line-strong' : st.state === 'ended' ? (st.key === 'CANCELLED' ? 'bg-danger' : 'bg-warning') : 'bg-success'}`} />}
            <span className={`rounded-chip border ${st.state === 'current' || st.state === 'ended' ? 'size-2.5' : 'size-2'} ${circle}`} />
          </span>
        );
      })}
    </span>
  );
}
