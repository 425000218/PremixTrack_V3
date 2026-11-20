// Trang "Báo cáo" (F10, Gói module M15; US-RPT-00): khung tab chung cho năm báo cáo chỉ đọc. Tải riêng bằng React.lazy (App.tsx)
// để Recharts chỉ nằm trong phần tải của trang này (AC-RPT-00.11). Quyền `report.view` kiểm ở RouteGuard và ở server (BR-75).
// Mỗi báo cáo (bước B2 → B6) thêm MỘT dòng vào REPORT_TAB_CONTENT; tab chưa có thì không hiện. Chưa có tab nào → trạng thái rỗng.
import type { ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useI18n } from '../i18n';
import { PageHeader } from '../layout/PageHeader';
import { Card } from '../ui/Card';
import { TabPanel, Tabs } from '../ui/Tabs';
import { ForecastChangesTab } from './ForecastChangesTab';
import { MaterialConsumptionTab } from './MaterialConsumptionTab';
import { InboundScheduleTab } from './inbound/InboundScheduleTab';
import { availableTabs, resolveReportTab, type ReportTabKey } from './reportTabs';
import { PoTrackingTab } from './po/PoTrackingTab';
import { SupplierReceiptsTab } from './SupplierReceiptsTab';

/** Ngữ cảnh trang cho nội dung tab: tab đã có (để liên kết chéo không cụt) và hàm mở một tab. */
interface TabContext {
  available: readonly ReportTabKey[];
  openTab(key: ReportTabKey): void;
}

/** Nội dung từng tab đã có (B2: Lịch nhập, B3: Nhập theo NCC, B4: Theo dõi PO, B5: Tiêu hao, B6: Biến động dự báo). */
const REPORT_TAB_CONTENT: Partial<Record<ReportTabKey, (ctx: TabContext) => ReactNode>> = {
  inbound: (ctx) => <InboundScheduleTab onOpenPoTab={ctx.available.includes('po') ? () => ctx.openTab('po') : undefined} />,
  receipts: () => <SupplierReceiptsTab />,
  consumption: () => <MaterialConsumptionTab />,
  po: () => <PoTrackingTab />,
  forecast: () => <ForecastChangesTab />,
};

export default function ReportsPage() {
  const { t } = useI18n();
  const [params, setParams] = useSearchParams();
  const tabs = availableTabs(Object.keys(REPORT_TAB_CONTENT));
  const tab = resolveReportTab(params.get('tab'), tabs);

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <PageHeader title={t.reports.page.title} subtitle={t.reports.page.subtitle} />
      {tab === null ? (
        <Card title={t.reports.page.emptyTitle} band bodyClassName="p-5">
          <p className="text-sm text-fg-muted">{t.reports.page.emptyText}</p>
        </Card>
      ) : (
        <>
          <Tabs label={t.reports.page.tabsLabel} idPrefix="reports" active={tab} onChange={(key) => setParams({ tab: key })} tabs={tabs.map((key) => ({ id: key, label: t.reports.page.tab[key] }))} />
          <TabPanel idPrefix="reports" id={tab}>
            {/* key: đổi tab thì bộ lọc, bảng của tab mới bắt đầu lại từ đầu. */}
            <div key={tab}>{REPORT_TAB_CONTENT[tab]?.({ available: tabs, openTab: (key) => setParams({ tab: key }) })}</div>
          </TabPanel>
        </>
      )}
    </section>
  );
}
