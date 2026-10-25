// Màn hình "Nạp dữ liệu" (F03, đặc tả mục 9): tab Bộ ngày chốt, Forecast, Master Data (cần import.run) và Lịch sử nạp (cần import.view).
// Tab chỉ hiện theo quyền; quyền thật vẫn kiểm ở server.
import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { DailySetTab } from './DailySetTab';
import { ForecastTab } from './ForecastTab';
import { HistoryTab } from './HistoryTab';
import { MasterDataTab } from './MasterDataTab';

type TabId = 'daily' | 'forecast' | 'master' | 'history';

export function ImportPage() {
  const { user } = useAuth();
  const canRun = can(user, 'import.run');
  const tabs: { id: TabId; label: string }[] = [
    ...(canRun
      ? ([
          { id: 'daily', label: 'Bộ ngày chốt' },
          { id: 'forecast', label: 'Forecast' },
          { id: 'master', label: 'Master Data' },
        ] as const)
      : []),
    { id: 'history', label: 'Lịch sử nạp' },
  ];
  const [active, setActive] = useState<TabId>(canRun ? 'daily' : 'history');

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Nạp dữ liệu</h1>
      <div role="tablist" className="flex flex-wrap gap-1 border-b border-slate-200 dark:border-slate-800">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={active === t.id}
            onClick={() => setActive(t.id)}
            className={`px-3 py-2 text-sm ${
              active === t.id
                ? 'border-b-2 border-sky-600 font-semibold'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {!canRun && (
        <p className="rounded bg-slate-50 px-3 py-2 text-sm text-slate-600 dark:bg-slate-800/60 dark:text-slate-300">
          Tài khoản của bạn chỉ có quyền xem lịch sử nạp.
        </p>
      )}
      {active === 'daily' && canRun && <DailySetTab onOpenHistory={() => setActive('history')} />}
      {active === 'forecast' && canRun && <ForecastTab onOpenHistory={() => setActive('history')} />}
      {active === 'master' && canRun && <MasterDataTab />}
      {active === 'history' && <HistoryTab />}
    </div>
  );
}
