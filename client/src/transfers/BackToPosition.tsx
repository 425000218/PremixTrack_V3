// Nút quay về chi tiết cặp ở Vị thế, dùng ở Danh sách TO và trang chi tiết TO (US-POS-01, AC-POS-01.111).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listCatalogOptions, listFactoryOptions } from '../catalog/catalogApi';
import { useI18n } from '../i18n';
import { parseDeliveryPlanLink, positionOpenPath } from '../position/pairLinks';
import { Button } from '../ui/Button';

/**
 * Nút "← Quay lại Vị thế" khi vào từ chi tiết cặp (AC-POS-01.111), cùng cách kiểm cặp như Kế hoạch giao (AC-SUP-06.11, .12): nhà máy trong
 * phạm vi và cặp đang theo dõi; sai thì không có nút, trang như vào từ menu. Ngữ cảnh chỉ nằm trên URL nên F5 và đổi tab vẫn còn.
 */
export function BackToPosition({ params }: { params: URLSearchParams }) {
  const { t } = useI18n();
  const navigate = useNavigate();
  const link = parseDeliveryPlanLink(params);
  const pairId = link.fromPosition ? `${link.factoryId}-${link.materialId}` : '';
  const [pair, setPair] = useState<{ id: string; label: string } | null>(null);

  useEffect(() => {
    if (!pairId) return;
    const [factoryId, materialId] = pairId.split('-');
    let alive = true;
    Promise.all([listFactoryOptions(), listCatalogOptions('/factory-materials', `factoryId=${factoryId}&pageSize=all&sort=materialCode`)])
      .then(([fs, fm]) => {
        const factory = fs.find((f) => String(f.factoryId) === factoryId);
        const material = fm.data.find((m) => String(m.materialId) === materialId && m.isActive);
        if (alive && factory && material) setPair({ id: pairId, label: `${factory.factoryCode} · ${material.materialCode}` });
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [pairId]);

  if (!pairId || pair?.id !== pairId) return null;
  const label = t.deliveryPlans.fromPosition.back(pair.label);
  return (
    <Button aria-label={label} title={label} className="shrink-0 whitespace-nowrap" onClick={() => navigate(positionOpenPath(link.snapshotDate, link.factoryId, link.materialId, link.jump))}>
      {label}
    </Button>
  );
}
