// Màn hình "Nạp dữ liệu" (F03, đặc tả mục 9). Bước 4 có tab Master Data (cần import.run). Bước 5 thêm tab Bộ ngày chốt,
// Forecast và Lịch sử (tab Lịch sử chỉ cần import.view). Quyền thật vẫn kiểm ở server.
import { useAuth } from '../auth/AuthProvider';
import { can } from '../auth/authApi';
import { CARD } from '../ui/styles';
import { MasterDataTab } from './MasterDataTab';

export function ImportPage() {
  const { user } = useAuth();
  const canRun = can(user, 'import.run');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">Nạp dữ liệu</h1>
      <div role="tablist" className="flex gap-1 border-b border-slate-200 dark:border-slate-800">
        <span role="tab" aria-selected="true" className="border-b-2 border-sky-600 px-3 py-2 text-sm font-semibold">
          Master Data
        </span>
      </div>
      {canRun ? (
        <MasterDataTab />
      ) : (
        <p className={`${CARD} p-4 text-sm text-slate-600 dark:text-slate-300`}>
          Tài khoản của bạn chỉ có quyền xem lịch sử nạp; tab Lịch sử sẽ có ở bước sau.
        </p>
      )}
    </div>
  );
}
