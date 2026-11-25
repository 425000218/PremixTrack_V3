// Nhãn nhà cung cấp ở ô hẹp (Q-130, AC-SUP-06.16): có tên viết tắt thì hiện tên viết tắt, tên đầy đủ nằm ở `title`;
// không có thì hiện tên đầy đủ như trước. Hàm thuần (không React) để test không phải nạp thư viện giao diện.

export interface SupplierNames {
  /** Tên đầy đủ (luôn có). */
  name: string;
  /** Tên viết tắt; null, undefined hoặc rỗng = chưa có. */
  shortName?: string | null;
}

export interface SupplierLabelParts {
  /** Chữ hiện ra. */
  text: string;
  /** Tên đầy đủ để rê chuột xem; undefined khi chữ hiện ra đã là tên đầy đủ. */
  title: string | undefined;
}

export function supplierLabelParts({ name, shortName }: SupplierNames): SupplierLabelParts {
  const short = shortName?.trim();
  if (short) return { text: short, title: name };
  return { text: name, title: undefined };
}

/** Chữ thuần (ảnh canvas, ô Excel, aria-label): tên viết tắt nếu có, ngược lại tên đầy đủ. */
export const supplierLabelText = (names: SupplierNames): string => supplierLabelParts(names).text;

/** Chỗ đủ rộng (khung chi tiết): tên đầy đủ, kèm tên viết tắt trong ngoặc nếu có. */
export const supplierWithShort = (name: string, shortName?: string | null): string => {
  const short = shortName?.trim();
  return short ? `${name} (${short})` : name;
};
