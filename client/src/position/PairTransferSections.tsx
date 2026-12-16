// Hai mục Đề nghị điều chuyển ở chi tiết một cặp (F09, US-SUP-13, AC-SUP-13.9, .10), dùng chung cho khung trượt và trang đầy đủ (PositionDetailBody):
//  - "Nguồn điều chuyển": nhà máy cho, số kg dư, số kg đề xuất, nút "Đề nghị điều chuyển" từng dòng. Chỉ khi có `transfer-request.create` VÀ phạm vi ALL.
//  - "Đề nghị điều chuyển đang gửi": đề nghị SENT của cặp (chiều đi và đến) cho người có `transfer-request.view`; liên kết sang tab danh sách đã lọc.
// Mục "TO chờ xuất, chờ về" (BR-81, AC-POS-01.100 → .102) là khối riêng cạnh nhóm này, dữ liệu đi kèm chi tiết cặp (quyền position.view).
// Thiếu quyền thì hook KHÔNG gọi API tương ứng. Mục rỗng không thành khối: chi tiết cặp gom thành một dòng (AC-POS-01.27); có dữ liệu thì là khối gập/mở
// (AC-POS-01.80), bên trong dùng dòng chồng ô, không bảng nên không cuộn ngang ở 375 px. Số dư, đề xuất, ngày cần do server tính (G3). Server kiểm quyền và phạm vi (G5): đây chỉ ẩn hiện nút.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { Button } from '../ui/Button';
import { BUTTON, FOCUS_RING } from '../ui/styles';
import { listTransferRequests, listTransferSources, type TransferRequest, type TransferSource } from '../transfers/transferRequestApi';
import { pairRequestsPath, pairSentQuery, requestDirection } from '../transfers/transferRequestLogic';
import type { PendingTransfer, PendingTransferItem } from './positionApi';
import { FoldBlock, type FoldBlockProps } from './FoldBlock';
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

/** Trạng thái gập/mở do chi tiết cặp giữ (thanh nhảy mục "Chuyển" mở được khối từ ngoài). */
type Fold = Pick<FoldBlockProps, 'open' | 'onToggle' | 'compact'>;

export function SourcesSection({ sources, onCreate, ...fold }: Fold & { sources: TransferSource[]; onCreate(source: TransferSource): void }) {
  const { t, fmt } = useDisplay();
  const p = t.transferRequests.pair;
  return (
    <FoldBlock title={p.sourcesTitle(fmt.int(sources.length))} {...fold}>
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
    </FoldBlock>
  );
}

export function SentRequestsSection({ requests, factoryId, materialId, ...fold }: Fold & { requests: TransferRequest[]; factoryId: number; materialId: number }) {
  const { t, fmt, date } = useDisplay();
  const p = t.transferRequests.pair;
  const title = p.requestsTitle(fmt.int(requests.length));
  return (
    <FoldBlock
      title={title}
      {...fold}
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
    </FoldBlock>
  );
}

/**
 * TO chờ xuất, chờ về của cặp (AC-POS-01.100 → .102): số TO, kho bên kia, kg có dấu, ngày dự kiến ("quá ngày" khi ERP chưa báo xuất).
 * Câu "Sau khi xuất" chỉ khi server trả `afterShip` (không có ở cặp không nhu cầu hoặc thiếu số tồn). Mọi số do server tính (G3).
 */
export function PendingTransferSection({ items, afterShip, listHref, ...fold }: Fold & { items: PendingTransferItem[]; afterShip: PendingTransfer['afterShip']; /** Đích Danh sách TO của một số TO (AC-POS-01.109); không truyền khi thiếu `transfer.view`: số TO là chữ thường. */ listHref?: (transferNumber: string) => string }) {
  const { t, kg, doi, date } = useDisplay();
  const p = t.position.pending;
  const level = afterShip && (afterShip.level === 'CRITICAL' || afterShip.level === 'WARNING') ? t.position.level[afterShip.level] : null;
  return (
    <FoldBlock title={p.title(items.length)} {...fold}>
      <ul className="flex flex-col divide-y divide-line" aria-label={p.title(items.length)}>
        {items.map((x) => (
          <li key={`${x.transferNumber}-${x.direction}`} className="py-1 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className="min-w-0 [overflow-wrap:anywhere]">
                {listHref ? (
                  <Link className={`rounded font-medium text-primary hover:underline ${FOCUS_RING}`} to={listHref(x.transferNumber)}>
                    {x.transferNumber}
                  </Link>
                ) : (
                  <span className="font-medium">{x.transferNumber}</span>
                )}{' '}
                <span className="text-fg-muted">· {x.direction === 'OUT' ? p.out(x.otherFactoryCode) : p.in(x.otherFactoryCode)}</span>
              </span>
              <span className={`shrink-0 font-semibold tabular-nums ${x.direction === 'OUT' ? 'text-fg' : 'text-primary'}`}>
                {x.direction === 'OUT' ? '−' : '+'}
                {kg(x.qtyKg)} kg
              </span>
            </div>
            <div className="text-xs text-fg-muted">
              {p.date}: {date(x.date)}
              {x.overdue && <span className="ml-2 rounded-chip border border-warning/40 bg-warning-soft px-1 text-warning-soft-fg">{p.overdue}</span>}
            </div>
          </li>
        ))}
      </ul>
      {afterShip && <p className="text-sm">{p.afterShip(kg(afterShip.remainingKg), doi(afterShip.doi), level)}</p>}
    </FoldBlock>
  );
}

/** Nút Chuyển hàng (US-SUP-15) ở cuối nhóm điều chuyển, cùng dòng với chữ "mục rỗng" (nếu có), nên không thêm hàng riêng (AC-SUP-15.23). */
export function ManualTransferButton({ label, aria, onClick }: { label: string; aria: string; onClick(): void }) {
  return (
    <Button size="sm" className="ml-auto min-h-8 shrink-0 px-2" aria-label={aria} onClick={onClick}>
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
