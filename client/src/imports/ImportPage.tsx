// Màn hình "Nạp dữ liệu" (F03, đặc tả mục 9): tab Bộ ngày chốt, Forecast, Master Data (cần import.run) và Lịch sử nạp (cần import.view).
// Tab chỉ hiện theo quyền; quyền thật vẫn kiểm ở server.
import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { useI18n } from '../i18n';
import { DailySetTab } from './DailySetTab';
import { ForecastTab } from './ForecastTab';
import { HistoryTab } from './HistoryTab';
import { MasterDataTab } from './MasterDataTab';

type TabId = 'daily' | 'forecast' | 'master' | 'history';

export function ImportPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const canRun = can(user, 'import.run');
  const tabs: { id: TabId; label: string }[] = [
    ...(canRun
      ? ([
          { id: 'daily', label: t.imports.tab.daily },
          { id: 'forecast', label: t.imports.tab.forecast },
          { id: 'master', label: t.imports.tab.master },
        ] as const)
      : []),
    { id: 'history', label: t.imports.tab.history },
  ];
  const [active, setActive] = useState<TabId>(canRun ? 'daily' : 'history');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">{t.imports.title}</h1>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active === tab.id}
            onClick={() => setActive(tab.id)}
            className={`px-3 py-2 text-sm ${
              active === tab.id
                ? 'border-b-2 border-sky-600 font-semibold'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {!canRun && (
        <p className="rounded bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">{t.imports.viewOnly}</p>
      )}
      {active === 'daily' && canRun && <DailySetTab onOpenHistory={() => setActive('history')} />}
      {active === 'forecast' && canRun && <ForecastTab onOpenHistory={() => setActive('history')} />}
      {active === 'master' && canRun && <MasterDataTab />}
      {active === 'history' && <HistoryTab />}
    </div>
  );
}
