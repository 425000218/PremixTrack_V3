// Màn hình "Đề nghị mua" (F08, US-SUP-07, UF-08): tab Gợi ý (chọn dòng, sửa lượng, tạo) và tab Danh sách đề nghị (lọc, đổi trạng thái,
// xuất Excel). Nút Tạo, Đổi trạng thái, Xuất Excel chỉ hiện khi có purchase-request.create / .status / .export (ADMIN chỉ xem);
// server vẫn kiểm lại từng API. Tab đang mở giữ trên URL (?tab=).
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { ALERT_OK, BUTTON } from '../ui/styles';
import { NeedListTab } from './NeedListTab';
import { exportRequests, type PurchaseRequest } from './purchaseRequestApi';
import { errorText } from './RequestDialogs';
import { RequestListTab } from './RequestListTab';
import { SuggestionsTab } from './SuggestionsTab';

const ALL_TABS = [
  { key: 'suggestions', label: 'Gợi ý' },
  { key: 'list', label: 'Danh sách đề nghị' },
  { key: 'needs', label: 'Danh sách cần mua' },
] as const;
type TabKey = (typeof ALL_TABS)[number]['key'];

export function PurchaseRequestsPage() {
  const { user } = useAuth();
  const canCreate = can(user, 'purchase-request.create');
  const canStatus = can(user, 'purchase-request.status');
  const canExport = can(user, 'purchase-request.export');
  const canNeedView = can(user, 'purchase-need.view');
  const canNeedEdit = can(user, 'purchase-need.edit');
  const TABS = ALL_TABS.filter((t) => t.key !== 'needs' || canNeedView);
  const [params, setParams] = useSearchParams();
  const tab: TabKey = TABS.some((t) => t.key === params.get('tab')) ? (params.get('tab') as TabKey) : 'suggestions';
  const [notice, setNotice] = useState<string | null>(null);
  const [created, setCreated] = useState<PurchaseRequest[]>([]);
  const [exportError, setExportError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  function openTab(key: TabKey) {
    setParams(key === 'suggestions' ? {} : { tab: key }, { replace: true });
    setNotice(null);
  }

  async function exportCreated() {
    setExportError(null);
    try {
      const name = await exportRequests(created.map((r) => r.requestId));
      setNotice(`Đã xuất ${created.length} đề nghị ra file ${name}`);
      setCreated([]);
    } catch (err) {
      setExportError(errorText(err, 'Không xuất được file'));
    }
  }

  return (
    <section className="flex flex-col gap-4">
      <header>
        <h1 className="text-xl font-semibold">Đề nghị mua</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Gợi ý lượng cần mua từ vị thế, tạo đề nghị gửi bộ phận mua hàng, theo dõi trạng thái (SENT → MATCHED, EXPIRED hoặc CANCELLED) và danh sách cần mua từ báo thiếu nguồn.
        </p>
      </header>

      <div role="tablist" aria-label="Đề nghị mua" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls={`panel-${t.key}`}
            onClick={() => openTab(t.key)}
            className={`-mb-px rounded-t px-3 py-2 text-sm ${tab === t.key ? 'border-b-2 border-sky-600 font-semibold text-sky-700 dark:text-sky-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800'}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {notice && (
        <div role="status" className={ALERT_OK}>
          {notice}
        </div>
      )}
      {created.length > 0 && (
        <div role="status" className={`${ALERT_OK} flex flex-wrap items-center justify-between gap-2`}>
          <span>
            Đã tạo {created.length} đề nghị (SENT): {created.map((r) => r.requestCode).join(', ')}
          </span>
          {canExport && (
            <button type="button" className={BUTTON} onClick={exportCreated}>
              Xuất Excel các đề nghị vừa tạo
            </button>
          )}
        </div>
      )}
      {exportError && (
        <div role="alert" className="rounded bg-red-50 px-3 py-2 text-sm text-red-800 dark:bg-red-900/30 dark:text-red-300">
          {exportError}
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
