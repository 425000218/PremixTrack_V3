// Hiển thị tên nhà cung cấp ở chỗ hẹp (Q-130): tên viết tắt nếu có, `title` là tên đầy đủ; không có thì tên đầy đủ như cũ.
// Có tên viết tắt thì thêm tên đầy đủ dạng `sr-only` để trình đọc màn hình vẫn đọc được tên thật.
import { supplierLabelParts } from './supplierNames';

export function SupplierLabel({ name, shortName, className }: { name: string; shortName?: string | null; className?: string }) {
  const { text, title } = supplierLabelParts({ name, shortName });
  return (
    <span className={className} title={title}>
      {text}
      {title && <span className="sr-only"> ({title})</span>}
    </span>
  );
}
