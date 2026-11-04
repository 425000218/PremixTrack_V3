// Màn hình "Đề nghị mua" (F08, US-SUP-07, UF-08): tab Gợi ý (chọn dòng, sửa lượng, tạo) và tab Danh sách đề nghị (lọc, đổi trạng thái,
// xuất Excel). Nút Tạo, Đổi trạng thái, Xuất Excel chỉ hiện khi có purchase-request.create / .status / .export (ADMIN chỉ xem);
// server vẫn kiểm lại từng API. Tab đang mở giữ trên URL (?tab=). Chữ qua t, số qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { ALERT_ERROR, ALERT_OK } from '../ui/styles';
import { TabPanel, Tabs } from '../ui/Tabs';
import { held, heldError, type Held } from './heldMessage';
import { NeedListTab } from './NeedListTab';
import { exportRequests, type PurchaseRequest } from './purchaseRequestApi';
import { RequestListTab } from './RequestListTab';
import { SuggestionsTab } from './SuggestionsTab';
import { Button } from '../ui/Button';

const ALL_TABS = ['suggestions', 'list', 'needs'] as const;
type TabKey = (typeof ALL_TABS)[number];

export function PurchaseRequestsPage() {
  const { user } = useAuth();
  const { t, fmt } = useI18n();
  const p = t.purchaseRequests.page;
  const canCreate = can(user, 'purchase-request.create');
  const canStatus = can(user, 'purchase-request.status');
  const canExport = can(user, 'purchase-request.export');
  const canNeedView = can(user, 'purchase-need.view');
  const canNeedEdit = can(user, 'purchase-need.edit');
  const TABS = ALL_TABS.filter((k) => k !== 'needs' || canNeedView);
  const [params, setParams] = useSearchParams();
  const tab: TabKey = TABS.some((k) => k === params.get('tab')) ? (params.get('tab') as TabKey) : 'suggestions';
  const [notice, setNotice] = useState<Held | null>(null);
  const [created, setCreated] = useState<PurchaseRequest[]>([]);
  const [exportError, setExportError] = useState<Held | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  function openTab(key: TabKey) {
    setParams(key === 'suggestions' ? {} : { tab: key }, { replace: true });
    setNotice(null);
  }

  async function exportCreated() {
    setExportError(null);
    const count = created.length;
    try {
      const name = await exportRequests(created.map((r) => r.requestId));
      setNotice(held((m) => m.purchaseRequests.page.exported(fmt.int(count), name)));
      setCreated([]);
    } catch (err) {
      setExportError(heldError(err, (m) => m.purchaseRequests.page.exportError));
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <PageHeader title={p.title} subtitle={p.subtitle} />

      <Tabs label={p.tabList} idPrefix="pr" active={tab} onChange={openTab} tabs={TABS.map((k) => ({ id: k, label: p.tabs[k] }))} />

      {notice && (
        <div role="status" className={ALERT_OK}>
          {notice.msg(t)}
        </div>
      )}
      {created.length > 0 && (
        <div role="status" className={`${ALERT_OK} flex flex-wrap items-center justify-between gap-2`}>
          <span>{p.created(fmt.int(created.length), created.map((r) => r.requestCode).join(', '))}</span>
          {canExport && (
            <Button onClick={exportCreated}>{p.exportCreated}</Button>
          )}
        </div>
      )}
      {exportError && (
        <div role="alert" className={ALERT_ERROR}>
          {exportError.msg(t)}
        </div>
      )}

      {tab === 'suggestions' ? (
        <TabPanel idPrefix="pr" id="suggestions">
          <SuggestionsTab
            canCreate={canCreate}
            onCreated={(list) => {
              setNotice(null);
              setCreated(list);
              setReloadToken((k) => k + 1);
            }}
          />
        </TabPanel>
      ) : tab === 'needs' ? (
        <TabPanel idPrefix="pr" id="needs">
          <NeedListTab canEdit={canNeedEdit} reloadToken={reloadToken} onNotice={setNotice} />
        </TabPanel>
      ) : (
        <TabPanel idPrefix="pr" id="list">
          <RequestListTab
            canStatus={canStatus}
            canExport={canExport}
            reloadToken={reloadToken}
            onNotice={(m) => {
              setCreated([]);
              setNotice(m);
            }}
          />
        </TabPanel>
      )}
    </section>
  );
}
