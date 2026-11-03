// Đầu trang chung của nhóm trang vị thế (M4a, US-ALL-06): tiêu đề trang (h1) + mô tả, vạch xanh `primary` bên trái làm dấu nhận diện; nút hành động đặt bên phải.
// Chỉ dùng tên vai trò của brand.css. Tiêu đề từng khối bên dưới dùng SectionTitle (qua Card).
import type { ReactNode } from 'react';

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-l-4 border-primary pl-3">
      <div className="min-w-0">
        <h1 className="text-xl font-bold">{title}</h1>
        {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
      </div>
      {actions}
    </header>
  );
}
