// Hai mục Đề nghị điều chuyển ở chi tiết một cặp (F09, US-SUP-13, AC-SUP-13.9, .10), dùng chung cho khung trượt và trang đầy đủ (PositionDetailBody):
//  - "Nguồn điều chuyển": nhà máy cho, số kg dư, số kg đề xuất, nút "Đề nghị điều chuyển" từng dòng. Chỉ khi có `transfer-request.create` VÀ phạm vi ALL.
//  - "Đề nghị điều chuyển đang gửi": đề nghị SENT của cặp (chiều đi và đến) cho người có `transfer-request.view`; liên kết sang tab danh sách đã lọc.
// Thiếu quyền thì hook KHÔNG gọi API tương ứng. Mục rỗng không vẽ thẻ: chi tiết cặp gom thành một dòng (AC-POS-01.27); có dữ liệu thì dùng dòng chồng
// ô, không bảng nên không cuộn ngang ở 375 px. Số dư, đề xuất, ngày cần do server tính (G3). Server kiểm quyền và phạm vi (G5): đây chỉ ẩn hiện nút.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { BUTTON } from '../ui/styles';
import { listTransferRequests, listTransferSources, type TransferRequest, type TransferSource } from '../transfers/transferRequestApi';
import { pairRequestsPath, pairSentQuery, requestDirection } from '../transfers/transferRequestLogic';
import { useDisplay } from './positionUi';

export type LoadState<T> = { state: 'off' | 'loading' | 'error' } | { state: 'ready'; list: T[] };

/** Tải hai danh sách của cặp; `canSources` / `canRequests` false thì không gọi API (trạng thái 'off'). `reloadKey` đổi thì tải lại. */
export function usePairTransfer(args: { factoryId: number; materialId: number; snapshotDate: string; canSources: boolean; canRequests: boolean; reloadKey: number }) {
  const { factoryId, materialId, snapshotDate, canSources, canRequests, reloadKey } = args;
  const [sources, setSources] = useState<LoadState<TransferSource>>({ state: canSources ? 'loading' : 'off' });
  const [requests, setRequests] = useState<LoadState<TransferRequest>>({ state: canRequests ? 'loading' : 'off' });

  useEffect(() => {
    if (!canSources) return setSources({ state: 'off' });
    const controller = new AbortController();
    setSources({ state: 'loading' });
    listTransferSources({ factoryId, materialId, snapshotDate }, controller.signal)
      .then((res) => setSources({ state: 'ready', list: res.data }))
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setSources({ state: 'error' });
      });
    return () => controller.abort();
  }, [canSources, factoryId, materialId, snapshotDate, reloadKey]);

  useEffect(() => {
    if (!canRequests) return setRequests({ state: 'off' });
    const controller = new AbortController();
    setRequests({ state: 'loading' });
    listTransferRequests(pairSentQuery(factoryId, materialId), controller.signal)
      .then((res) => setRequests({ state: 'ready', list: res.data }))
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
