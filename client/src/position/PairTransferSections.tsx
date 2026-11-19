// Hai mục Đề nghị điều chuyển ở chi tiết một cặp (F09, US-SUP-13, AC-SUP-13.9, .10), dùng chung cho khung trượt và trang đầy đủ (PositionDetailBody):
//  - "Nguồn điều chuyển": nhà máy cho, số kg dư, số kg đề xuất, nút "Đề nghị điều chuyển" từng dòng. Chỉ khi có `transfer-request.create` VÀ phạm vi ALL.
//  - "Đề nghị điều chuyển đang gửi": đề nghị SENT của cặp (chiều đi và đến) cho người có `transfer-request.view`; liên kết sang tab danh sách đã lọc.
// Thiếu quyền thì hook KHÔNG gọi API tương ứng. Mục rỗng không vẽ thẻ: chi tiết cặp gom thành một dòng (AC-POS-01.27); có dữ liệu thì dùng dòng chồng
// ô, không bảng nên không cuộn ngang ở 375 px. Số dư, đề xuất, ngày cần do server tính (G3). Server kiểm quyền và phạm vi (G5): đây chỉ ẩn hiện nút.
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { BUTTON, FOCUS_RING } from '../ui/styles';
import { listTransferRequests, listTransferSources, type TransferRequest, type TransferSource } from '../transfers/transferRequestApi';
import { pairRequestsPath, pairSentQuery, requestDirection } from '../transfers/transferRequestLogic';
import { useDisplay } from './positionUi';

export type LoadState<T> = { state: 'off' | 'loading' | 'error' } | { state: 'ready'; list: T[]; key: string };

/** Tải hai danh sách của cặp; `canSources` / `canRequests` false thì không gọi API (trạng thái 'off'). `reloadKey` đổi thì tải lại. */
export function usePairTransfer(args: { factoryId: number; materialId: number; snapshotDate: string; canSources: boolean; canRequests: boolean; reloadKey: number }) {
  const { factoryId, materialId, snapshotDate, canSources, canRequests, reloadKey } = args;
  const pairKey = `${factoryId}-${materialId}-${snapshotDate}`; // danh sách cũ chỉ giữ khi tải lại cùng một cặp (sau khi tạo), không bao giờ sang cặp khác
  const [sources, setSources] = useState<LoadState<TransferSource>>({ state: canSources ? 'loading' : 'off' });
  const [requests, setRequests] = useState<LoadState<TransferRequest>>({ state: canRequests ? 'loading' : 'off' });

  useEffect(() => {
    if (!canSources) return setSources({ state: 'off' });
    const controller = new AbortController();
    setSources((s) => (s.state === 'ready' && s.key === pairKey ? s : { state: 'loading' })); // tải lại sau khi tạo: giữ danh sách cũ, khỏi nhấp nháy
    listTransferSources({ factoryId, materialId, snapshotDate }, controller.signal)
      .then((res) => setSources({ state: 'ready', list: res.data, key: pairKey }))
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setSources({ state: 'error' });
      });
    return () => controller.abort();
  }, [canSources, factoryId, materialId, snapshotDate, reloadKey]);

  useEffect(() => {
    if (!canRequests) return setRequests({ state: 'off' });
    const controller = new AbortController();
    setRequests((s) => (s.state === 'ready' && s.key === pairKey ? s : { state: 'loading' }));
    listTransferRequests(pairSentQuery(factoryId, materialId), controller.signal)
      .then((res) => setRequests({ state: 'ready', list: res.data, key: pairKey }))
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setRequests({ state: 'error' });
      });
    return () => controller.abort();
  }, [canRequests, factoryId, materialId, reloadKey]);

  return { sources, requests };
}

const tightBody = (compact: boolean) => `flex flex-col ${compact ? 'gap-2 p-3 max-sm:gap-1.5 max-sm:p-2' : 'gap-3 p-4'}`;

export function SourcesSection({ sources, compact, onCreate }: { sources: TransferSource[]; compact: boolean; onCreate(source: TransferSource): void }) {
  const { t, fmt } = useDisplay();
  const p = t.transferRequests.pair;
  return (
    <Card title={p.sourcesTitle(fmt.int(sources.length))} band compact={compact} headingAs="h3" bodyClassName={tightBody(compact)}>
      <ul className="flex flex-col divide-y divide-line" aria-label={p.sourcesTitle(fmt.int(sources.length))}>
        {sources.map((s) => (
          <li key={s.fromFactoryId} className="flex items-center justify-between gap-2 py-1 first:pt-0 last:pb-0">
            <div className="flex min-w-0 flex-col">
              <span className="text-sm font-medium" title={s.fromFactoryName ?? undefined}>
                {s.fromFactoryCode}
              </span>
              <span className="text-xs text-fg-muted">{p.sourceLine(fmt.int(s.surplusKg), fmt.int(s.suggestedKg))}</span>
            </div>
            <Button size="sm" variant="primary" className="shrink-0" aria-label={p.createAria(s.fromFactoryCode)} onClick={() => onCreate(s)}>
              {p.createButton}
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

export function SentRequestsSection({ requests, factoryId, materialId, compact }: { requests: TransferRequest[]; factoryId: number; materialId: number; compact: boolean }) {
  const { t, fmt, date } = useDisplay();
  const p = t.transferRequests.pair;
  const title = p.requestsTitle(fmt.int(requests.length));
  return (
    <Card
      title={title}
      band
      compact={compact}
      headingAs="h3"
      bodyClassName={tightBody(compact)}
      actions={
        <Link className={`${BUTTON} min-h-8 px-2 py-0.5 text-xs`} to={pairRequestsPath(factoryId, materialId)} aria-label={p.openListAria}>
          {p.openList}
        </Link>
      }
    >
      <ul className="flex flex-col divide-y divide-line" aria-label={title}>
        {requests.map((r) => (
          <li key={r.transferRequestId} className="py-1 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="font-medium">{r.requestCode}</span> <span className="text-fg-muted">· {r.fromFactoryCode} → {r.toFactoryCode}</span>
              </span>
              <span className="shrink-0 tabular-nums">{fmt.int(r.requestedQtyKg)} kg</span>
            </div>
            <div className="text-xs text-fg-muted">
              {p.needBy(date(r.needByDate))} · {requestDirection(r, factoryId) === 'out' ? p.out : p.in}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Một dòng gọn của hai mục điều chuyển (AC-SUP-13.9, chủ dự án chốt 17/11/2026 để giữ AC-POS-01.29, AC-POS-01.33): mỗi mục có dữ liệu là một nút
 * "tên (n)" có aria-expanded, mặc định đóng; mục không có dữ liệu (hoặc tải lỗi) chỉ là chữ, không phải nút. Hai nút chung một hàng khi đủ chỗ.
 */
/** Một nút gập đứng trước hai nút điều chuyển (TO đang đi đường, Phiếu nhận): cùng dạng nút "tên (n)" có aria-expanded. */
export interface FoldItem {
  open: boolean;
  panelId: string;
  short: string;
  full: string;
  onToggle(): void;
}

/** Nút Chuyển hàng (US-SUP-15) trên hàng nút điều chuyển: cùng chiều cao với các nút gập để không tăng chiều cao khung (AC-SUP-15.23). */
export function ManualTransferButton({ label, aria, onClick }: { label: string; aria: string; onClick(): void }) {
  return (
    <Button size="sm" className="ml-auto min-h-8 shrink-0 px-2 max-sm:w-min max-sm:whitespace-normal max-sm:px-1 max-sm:py-0 max-sm:text-xs max-sm:leading-tight" aria-label={aria} onClick={onClick}>
      {label}
    </Button>
  );
}

/** Nút Chuyển hàng nằm trong dòng chữ "mục rỗng" (AC-POS-01.27): không làm cao dòng; vùng bấm mở rộng bằng lớp phủ, không chiếm chỗ. */
export function ManualTransferInline({ label, aria, onClick }: { label: string; aria: string; onClick(): void }) {
  return (
    <button type="button" className={`relative whitespace-nowrap rounded font-medium text-primary underline underline-offset-2 after:absolute after:-inset-x-1 after:-inset-y-2.5 ${FOCUS_RING}`} aria-label={aria} onClick={onClick}>
      {label}
    </button>
  );
}

export function TransferToggleRow(props: {
  /** Nút Chuyển hàng ở cuối hàng (US-SUP-15); không truyền khi thiếu quyền. */
  action?: ReactNode;
  /** Nút gập của TO đang đi đường và Phiếu nhận sau ngày chốt (khung trượt, AC-POS-01.27); chỉ truyền mục có dữ liệu. */
  leading?: FoldItem[];
  sources: LoadState<TransferSource>;
  requests: LoadState<TransferRequest>;
  sourcesOpen: boolean;
  requestsOpen: boolean;
  onToggleSources(): void;
  onToggleRequests(): void;
  sourcesId: string;
  requestsId: string;
}) {
  const { t, fmt } = useDisplay();
  const p = t.transferRequests.pair;
  // Dưới 640 px nhãn rút gọn một chữ ("Nguồn (2)", "Đề nghị (2)") để hai nút vừa một hàng ở 375 px; tên đầy đủ vẫn là nhãn cho trình đọc màn hình.
  const both = (short: string, full: string) => (
    <>
      <span className="sm:hidden" aria-hidden="true">{short}</span>
      <span className="max-sm:hidden">{full}</span>
    </>
  );
  const leading = props.leading ?? [];
  const toggle = (open: boolean, short: string, full: string, id: string, onClick: () => void, first: boolean) => (
    <Button variant="ghost" size="sm" className={`min-h-8 px-1.5 max-sm:gap-1 max-sm:px-1 max-sm:text-xs${props.action ? ' max-sm:px-0.5!' : ''}`} aria-expanded={open} aria-controls={id} aria-label={full} onClick={onClick} {...(first ? { 'data-jump-title': '' } : {})}>
      <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      {both(short, full)}
    </Button>
  );
  const sourcesN = props.sources.state === 'ready' ? props.sources.list.length : 0;
  const requestsN = props.requests.state === 'ready' ? props.requests.list.length : 0;
  const note = (state: LoadState<unknown>['state'], short: string, empty: string, error: string) => (state === 'ready' ? both(short, empty) : state === 'error' ? error : null);
  const sourcesNote = sourcesN === 0 ? note(props.sources.state, p.sourcesShort('0'), p.sourcesEmpty, p.sourcesLoadError) : null;
  const requestsNote = requestsN === 0 ? note(props.requests.state, p.requestsShort('0'), p.requestsEmpty, p.requestsLoadError) : null;
  return (
    <div className={`flex flex-wrap items-center gap-x-1 gap-y-0.5 ${props.action ? 'max-sm:gap-x-0.5' : ''}`}>
      {leading.map((f, i) => (
        <span key={f.panelId} className="contents">
          {toggle(f.open, f.short, f.full, f.panelId, f.onToggle, i === 0)}
        </span>
      ))}
      {sourcesN > 0 ? toggle(props.sourcesOpen, p.sourcesShort(fmt.int(sourcesN)), p.sourcesTitle(fmt.int(sourcesN)), props.sourcesId, props.onToggleSources, leading.length === 0) : sourcesNote && <span className="px-1.5 text-sm text-fg-muted">{sourcesNote}</span>}
      {requestsN > 0 ? toggle(props.requestsOpen, p.requestsShort(fmt.int(requestsN)), p.requestsToggle(fmt.int(requestsN)), props.requestsId, props.onToggleRequests, leading.length === 0 && sourcesN === 0) : requestsNote && <span className="px-1.5 text-sm text-fg-muted">{requestsNote}</span>}
      {props.action}
    </div>
  );
}
