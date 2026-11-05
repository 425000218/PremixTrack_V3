// Trang chi tiết một cặp (F04a, US-POS-01, AC-POS-01.3), đường dẫn /position/detail?factoryId&materialId&snapshotDate: mở trực tiếp hoặc từ mã NL ở bảng Vị thế.
// Phần thân dùng chung với panel trượt của bảng Vị thế (PositionDetailBody); trang chỉ thêm liên kết quay lại và thanh "dữ liệu cũ" (BR-48).
import { Link, useSearchParams } from 'react-router-dom';
import { StaleDataBanner } from '../data-freshness/StaleDataBanner';
import { FOCUS_RING } from '../ui/styles';
import { PositionDetailBody } from './PositionDetailBody';
import { useDisplay } from './positionUi';

export function PositionDetailPage() {
  const { t } = useDisplay();
  const [params] = useSearchParams();
  return (
    <section className="flex flex-col gap-4">
      <Link to="/position" className={`inline-flex items-center self-start rounded text-sm font-medium text-primary hover:underline max-md:min-h-10 ${FOCUS_RING}`}>
        {t.position.detail.back}
      </Link>
      <StaleDataBanner />
      <PositionDetailBody
        factoryId={params.get('factoryId') ?? ''}
        materialId={params.get('materialId') ?? ''}
        snapshotDate={params.get('snapshotDate') ?? undefined}
        layout="page"
      />
    </section>
  );
}
