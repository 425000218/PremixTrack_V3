// Nội dung panel chi tiết (Drawer) của ba tab Đề nghị mua (US-SUP-07, US-SUP-10, AC-SUP-07.8): chỉ hiện số đã có trong dòng bảng;
// riêng tab Gợi ý đọc thêm GET /position/detail (API sẵn có) để lấy tồn khả dụng và "Đặt muộn nhất". Không tính lại công thức (G3).
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getPositionDetail, type PositionDetail } from '../position/positionApi';
import { LevelBadge, useDisplay } from '../position/positionUi';
import { BUTTON } from '../ui/styles';
import { supplierWithShort as withShort } from '../ui/supplierNames';
import type { PurchaseNeed } from './purchaseNeedApi';
import type { PurchaseRequest, Suggestion } from './purchaseRequestApi';
import { RequestStepper } from './RequestStepper';

export interface DetailItem {
  label: string;
  value: ReactNode;
}

/** Danh sách nhãn : giá trị; hai cột từ 640px, một cột ở màn hẹp. */
export function DetailList({ items }: { items: DetailItem[] }) {
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {items.map((it) => (
        <div key={it.label} className="flex min-w-0 flex-col gap-0.5">
          <dt className="text-xs text-fg-muted">{it.label}</dt>
          <dd className="min-w-0 break-words text-sm">{it.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Đường dẫn trang chi tiết cặp (Vị thế) theo ngày chốt của dòng. */
export const pairLink = (r: Pick<Suggestion, 'factoryId' | 'materialId' | 'snapshotDate'>) =>
  `/position/detail?factoryId=${r.factoryId}&materialId=${r.materialId}&snapshotDate=${r.snapshotDate}`;

/** Nút "Xem chi tiết cặp" đặt ở chân panel Gợi ý. */
export function PairLink({ row }: { row: Suggestion }) {
  const { t } = useDisplay();
  return (
    <Link className={BUTTON} to={pairLink(row)}>
      {t.purchaseRequests.detail.openPair}
    </Link>
  );
}

export function SuggestionDetail({ row }: { row: Suggestion }) {
  const { t, kg, doi, date } = useDisplay();
  const pr = t.purchaseRequests;
  const sg = pr.suggestions;
  const dash = <span className="text-fg-muted">{t.position.dash}</span>;
  const [extra, setExtra] = useState<PositionDetail | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    setExtra(null);
    getPositionDetail({ factoryId: String(row.factoryId), materialId: String(row.materialId), snapshotDate: row.snapshotDate }, controller.signal)
      .then((d) => {
        setExtra(d);
        setState('ready');
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err instanceof ApiError && err.status === 401)) return;
        setState('error');
      });
    return () => controller.abort();
  }, [row.factoryId, row.materialId, row.snapshotDate]);

  const tier2 = extra?.projection?.tier2 ?? null;
  const extraText = (v: ReactNode) => (state === 'loading' ? <span className="text-fg-muted">…</span> : v);
  const orderBy = tier2?.orderByDate ? date(tier2.orderByDate) : tier2?.orderByMissing ? <span className="text-fg-muted">{t.position.projection.missing[tier2.orderByMissing]}</span> : dash;
  const items: DetailItem[] = [
    { label: pr.col.factory, value: row.factoryName ? `${row.factoryCode} — ${row.factoryName}` : row.factoryCode },
    { label: pr.col.materialCode, value: <span className="font-mono">{row.materialCode}</span> },
    { label: pr.col.materialName, value: row.materialName },
    { label: pr.filter.level, value: <LevelBadge level={row.level} /> },
    { label: pr.col.snapshotDate, value: date(row.snapshotDate) },
    { label: sg.col.doi, value: doi(row.doi) },
    { label: pr.detail.available, value: extraText(extra ? kg(extra.position.availableKg) : dash) },
    { label: sg.col.daily, value: kg(row.dailyKg) },
    { label: sg.col.poPending, value: kg(row.poPendingKg) },
    { label: sg.col.sent, value: kg(row.sentKg) },
    ...(row.transferInboundKg > 0 ? [{ label: t.transferRequests.suggestion.inbound, value: `${kg(row.transferInboundKg)} (${t.transferRequests.suggestion.inboundHint})` }] : []),
    { label: sg.col.base, value: `${kg(row.baseKg)} ${sg.col.coverCell(row.coverDays)}` },
    { label: sg.col.suggested, value: <strong>{kg(row.suggestedKg)}</strong> },
    { label: pr.col.supplier, value: row.supplierName ? withShort(row.supplierName, row.supplierShortName) : dash },
    { label: sg.col.needBy, value: date(row.needByDate) },
    { label: pr.detail.stockout, value: date(row.stockoutDate) },
    { label: pr.detail.orderBy, value: extraText(orderBy) },
  ];
  return (
    <div className="flex flex-col gap-4">
      <DetailList items={items} />
      {state === 'error' && <p className="text-xs text-fg-muted">{pr.detail.extraError}</p>}
    </div>
  );
}

export function RequestDetail({ request: r, status, erp }: { request: PurchaseRequest; status: ReactNode; /** Mục trạng thái ERP (AC-SUP-07.25). */ erp?: ReactNode }) {
  const { t, kg, date, dateTime } = useDisplay();
  const pr = t.purchaseRequests;
  const dash = <span className="text-fg-muted">{t.position.dash}</span>;
  const items: DetailItem[] = [
    { label: pr.list.code, value: <span className="font-mono">{r.requestCode}</span> },
    { label: pr.col.status, value: status },
    { label: pr.col.factory, value: r.factoryName ? `${r.factoryCode} — ${r.factoryName}` : r.factoryCode },
    { label: pr.col.materialCode, value: <span className="font-mono">{r.materialCode}</span> },
    { label: pr.col.materialName, value: r.materialName },
    { label: pr.list.kg, value: kg(r.requestedQtyKg) },
    { label: pr.col.supplier, value: r.supplierName ? withShort(r.supplierName, r.supplierShortName) : dash },
    { label: pr.list.needBy, value: date(r.needByDate) },
    { label: pr.list.createdDate, value: date(r.requestDate) },
    { label: pr.col.createdBy, value: r.createdByName },
    { label: pr.detail.createdAt, value: dateTime(r.createdAt) },
    { label: pr.col.poNumber, value: r.matchedPoNumber ?? dash },
  ];
  return (
    <div className="flex flex-col gap-5">
      <RequestStepper request={r} />
      <DetailList items={items} />
      {erp}
    </div>
  );
}

export function NeedDetail({ need: n, status }: { need: PurchaseNeed; status: ReactNode }) {
  const { t, kg, date, dateTime } = useDisplay();
  const pr = t.purchaseRequests;
  const items: DetailItem[] = [
    { label: pr.col.factory, value: n.factoryName ? `${n.factoryCode} — ${n.factoryName}` : n.factoryCode },
    { label: pr.col.materialCode, value: <span className="font-mono">{n.materialCode}</span> },
    { label: pr.col.materialName, value: n.materialName },
    { label: pr.needs.shortage, value: <strong>{kg(n.shortageKg)}</strong> },
    { label: pr.col.snapshotDate, value: date(n.snapshotDate) },
    { label: pr.col.status, value: status },
    { label: pr.col.addedBy, value: n.createdByName },
    { label: pr.col.at, value: dateTime(n.createdAt) },
  ];
  return <DetailList items={items} />;
}
