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
import { PageHeader } from '../layout/PageHeader';
import { TabPanel, Tabs } from '../ui/Tabs';
import { ALERT_INFO } from '../ui/styles';

type TabId = 'daily' | 'forecast' | 'master' | 'history';

export function ImportPage() {
  const { user } = useAuth();
  const { t } = useI18n();
  const canRun = can(user, 'import.run');
  // Tab Forecast hiện cho mọi người có import.view (xem các file dự báo đã nạp); phần nạp file và chọn file chốt trong tab chỉ hiện khi có import.run.
  const tabs: { id: TabId; label: string }[] = [
    ...(canRun ? ([{ id: 'daily', label: t.imports.tab.daily }] as const) : []),
    { id: 'forecast', label: t.imports.tab.forecast },
    ...(canRun ? ([{ id: 'master', label: t.imports.tab.master }] as const) : []),
    { id: 'history', label: t.imports.tab.history },
  ];
  const [active, setActive] = useState<TabId>(canRun ? 'daily' : 'history');

  return (
    <div className="flex flex-col gap-4">
      <PageHeader title={t.imports.title} subtitle={t.imports.subtitle} />
      <Tabs<TabId> label={t.imports.tabList} idPrefix="imports" active={active} onChange={setActive} tabs={tabs} />
      {!canRun && <p className={ALERT_INFO}>{t.imports.viewOnly}</p>}
      {active === 'daily' && canRun && (
        <TabPanel idPrefix="imports" id="daily">
          <DailySetTab onOpenHistory={() => setActive('history')} />
        </TabPanel>
      )}
      {active === 'forecast' && (
        <TabPanel idPrefix="imports" id="forecast">
          <ForecastTab canRun={canRun} onOpenHistory={() => setActive('history')} />
        </TabPanel>
      )}
      {active === 'master' && canRun && (
        <TabPanel idPrefix="imports" id="master">
          <MasterDataTab />
        </TabPanel>
      )}
      {active === 'history' && (
        <TabPanel idPrefix="imports" id="history">
          <HistoryTab />
        </TabPanel>
      )}
    </div>
  );
}
