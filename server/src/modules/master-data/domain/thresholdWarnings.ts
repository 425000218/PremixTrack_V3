// Cảnh báo mềm khi ghi đè ngưỡng cặp (F02b, BR-12c, AC-SUP-09.3). Hàm thuần: nơi gọi lấy nhu cầu tháng hiệu lực của cặp
// từ cùng đường tính với bảng vị thế (số sửa tay áp dụng tại ngày chốt, BR-05b, không có thì Forecast, BR-14), không tính lại ở đây (G3).

/** Nguồn của nhu cầu tháng hiệu lực: số sửa tay áp dụng tại ngày chốt, hoặc Forecast mới nhất có ngày lập ≤ ngày chốt. */
export type DemandSource = 'DEMAND_OVERRIDE' | 'FORECAST';

export interface DeliveryQtyWarning {
  code: 'DELIVERY_QTY_OVER_MONTHLY_DEMAND';
  /** Định mức một chuyến vừa nhập, kg. */
  deliveryQtyKg: number;
  /** Nhu cầu tháng hiệu lực, kg. */
  monthlyDemandKg: number;
  source: DemandSource;
  message: string;
}

const SOURCE_LABEL: Record<DemandSource, string> = { DEMAND_OVERRIDE: 'số sửa tay', FORECAST: 'Forecast' };

/** Số tấn, tối đa 1 chữ số lẻ, dấu phẩy thập phân kiểu Việt (14,4 tấn). */
function tons(kg: number): string {
  return (Math.round(kg / 100) / 10).toString().replace('.', ',');
}

/**
 * BR-12c: định mức một chuyến (DeliveryQtyKg) LỚN HƠN nhu cầu tháng hiệu lực thì cảnh báo (bằng thì không). Không chặn: nơi gọi vẫn lưu.
 * Không có định mức, không có nhu cầu tháng (null) hoặc nhu cầu tháng ≤ 0 → không cảnh báo.
 */
export function warnDeliveryQtyOverDemand(
  deliveryQtyKg: number | null,
  demandMonthKg: number | null,
  source: DemandSource | null,
): DeliveryQtyWarning | null {
  if (deliveryQtyKg === null || demandMonthKg === null || source === null || demandMonthKg <= 0) return null;
  if (!(deliveryQtyKg > demandMonthKg)) return null;
  return {
    code: 'DELIVERY_QTY_OVER_MONTHLY_DEMAND',
    deliveryQtyKg,
    monthlyDemandKg: demandMonthKg,
    source,
    message: `Định mức một chuyến ${tons(deliveryQtyKg)} tấn lớn hơn nhu cầu tháng hiệu lực ${tons(demandMonthKg)} tấn/tháng (${SOURCE_LABEL[source]}). Vẫn lưu được.`,
  };
}
