// Màn hình "Đề nghị mua" (F08, US-SUP-07, UF-08): tab Gợi ý (chọn dòng, sửa lượng, tạo) và tab Danh sách đề nghị (lọc, đổi trạng thái,
// xuất Excel). Nút Tạo, Đổi trạng thái, Xuất Excel chỉ hiện khi có purchase-request.create / .status / .export (ADMIN chỉ xem);
// server vẫn kiểm lại từng API. Tab đang mở giữ trên URL (?tab=). Chữ qua t, số qua fmt (US-ALL-04); thông báo cất dạng hàm (heldMessage.ts).
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { ALERT_OK, BUTTON } from '../ui/styles';
import { held, heldError, type Held } from './heldMessage';
import { NeedListTab } from './NeedListTab';
import { exportRequests, type PurchaseRequest } from './purchaseRequestApi';
import { RequestListTab } from './RequestListTab';
import { SuggestionsTab } from './SuggestionsTab';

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
      <header>
        <h1 className="text-xl font-semibold">{p.title}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{p.subtitle}</p>
      </header>

      <div role="tablist" aria-label={p.tabList} className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {TABS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            id={`tab-${k}`}
            aria-selected={tab === k}
            aria-controls={`panel-${k}`}
            onClick={() => openTab(k)}
            className={`-mb-px rounded-t px-3 py-2 text-sm ${tab === k ? 'border-b-2 border-sky-600 font-semibold text-sky-700 dark:text-sky-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}
          >
            {p.tabs[k]}
          </button>
        ))}
      </div>

      {notice && (
        <div role="status" className={ALERT_OK}>
          {notice.msg(t)}
        </div>
      )}
      {created.length > 0 && (
        <div role="status" className={`${ALERT_OK} flex flex-wrap items-center justify-between gap-2`}>
          <span>{p.created(fmt.int(created.length), created.map((r) => r.requestCode).join(', '))}</span>
          {canExport && (
            <button type="button" className={BUTTON} onClick={exportCreated}>
              {p.exportCreated}
            </button>
          )}
        </div>
      )}
      {exportError && (
        <div role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
          {exportError.msg(t)}
        </div>
      )}

      {tab === 'suggestions' ? (
        <div role="tabpanel" id="panel-suggestions" aria-labelledby="tab-suggestions">
          <SuggestionsTab
            canCreate={canCreate}
            onCreated={(list) => {
              setNotice(null);
              setCreated(list);
              setReloadToken((k) => k + 1);
            }}
          />
        </div>
      ) : tab === 'needs' ? (
        <div role="tabpanel" id="panel-needs" aria-labelledby="tab-needs">
          <NeedListTab canEdit={canNeedEdit} reloadToken={reloadToken} onNotice={setNotice} />
        </div>
      ) : (
        <div role="tabpanel" id="panel-list" aria-labelledby="tab-list">
          <RequestListTab
            canStatus={canStatus}
            canExport={canExport}
            reloadToken={reloadToken}
            onNotice={(m) => {
              setCreated([]);
              setNotice(m);
            }}
          />
        </div>
      )}
    </section>
  );
}
