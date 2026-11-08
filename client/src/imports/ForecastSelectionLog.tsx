// Nhật ký chọn file chốt dự báo (US-SUP-11; BR-57): GET /imports/forecast/selections, chỉ đọc. Bảng chỉ thêm dòng: dòng "Về mặc định"
// là lần đưa dự báo về file mặc định. Lọc theo tháng, nhà máy của bảng cha; tìm, sắp xếp, phân trang (Tất cả / 50 / 20 / 10) do API xử lý.
import { useMemo, useState } from 'react';
import { localizeApiMessage } from '../api/client';
import { useI18n } from '../i18n';
import { Button } from '../ui/Button';
import { DataTable, DEFAULT_TABLE_QUERY, toQueryString, type Column, type TableQuery } from '../ui/DataTable';
import { ALERT_ERROR } from '../ui/styles';
import { useServerList } from './HistoryTab';
import { monthLabel } from './forecastVersionLogic';
import { useImportFormat } from './importUi';
import { listForecastSelections, type ForecastSelection } from './importsApi';

export function ForecastSelectionLog({ month, factoryId, reloadKey }: { month: string; factoryId: string; reloadKey: number }) {
  const { t } = useI18n();
  const l = t.imports.forecast.versions.log;
  const { date, dateTime } = useImportFormat();
  const [query, setQuery] = useState<TableQuery>({ ...DEFAULT_TABLE_QUERY, sort: 'effectiveDate', order: 'desc' });
  const queryString = useMemo(() => toQueryString(query, { month, factoryId }), [query, month, factoryId]);
  const { rows, meta, loading, error, reload } = useServerList<ForecastSelection>((signal) => listForecastSelections(queryString, signal), [queryString, reloadKey]);

  const columns: Column<ForecastSelection>[] = [
    { key: 'selectedAt', label: l.col.selectedAt, sortKey: 'selectedAt', render: (r) => dateTime(r.selectedAt) },
    { key: 'selectedBy', label: l.col.selectedBy, sortKey: 'selectedBy', render: (r) => r.selectedByUsername },
    { key: 'periodMonth', label: l.col.month, sortKey: 'periodMonth', render: (r) => monthLabel(r.periodMonth) },
    { key: 'factoryCode', label: l.col.factory, sortKey: 'factoryCode', render: (r) => r.factoryCode },
    { key: 'versionDate', label: l.col.version, sortKey: 'versionDate', render: (r) => (r.versionDate ? date(r.versionDate) : l.defaultRow) },
    { key: 'effectiveDate', label: l.col.effective, sortKey: 'effectiveDate', render: (r) => date(r.effectiveDate) },
    { key: 'reason', label: l.col.reason, render: (r) => r.reason ?? '—', className: 'whitespace-normal min-w-48' },
  ];

  return (
    <section aria-label={l.title} className="flex flex-col gap-2">
      {error && (
        <div className={ALERT_ERROR} role="alert">
          {localizeApiMessage(error)}
          <Button className="ml-2" onClick={reload}>
            {t.imports.common.retry}
          </Button>
        </div>
      )}
      <DataTable
        columns={columns}
        rows={rows}
        rowKey={(r) => r.selectionId}
        meta={meta}
        query={query}
        onQueryChange={setQuery}
        loading={loading}
        searchPlaceholder={l.searchPlaceholder}
        emptyText={error ? l.loadFailed : l.empty}
      />
    </section>
  );
}
