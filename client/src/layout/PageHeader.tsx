// Đầu trang chung (M4a, US-ALL-06): tiêu đề trang (h1) + mô tả; nút hành động đặt bên phải. UI-1 (chủ dự án duyệt 30/11/2026, AC-ALL-06.38):
// bỏ vạch xanh bên trái (trang trí); mô tả tối đa MỘT dòng, dài thì cắt "…" và có `title` để rê chuột đọc đủ (chỉ khi mô tả là chuỗi).
// Chỉ dùng tên vai trò của brand.css. Tiêu đề từng khối bên dưới dùng SectionTitle (qua Card).
// Toàn màn hình (AC-LAY-06.23): một dòng gọn (tiêu đề nhỏ, ẩn mô tả) và nút "Thoát toàn màn hình" nằm cùng hàng, thay hàng nút thoát riêng của AppLayout,
// để bảng dữ liệu bên dưới được thêm chiều cao.
import { useEffect, type ReactNode } from 'react';
import { useI18n } from '../i18n';
import { useFullscreen, useFullscreenExit } from './fullscreenContext';
import { Icon } from './navIcons';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  const fullscreen = useFullscreen();
  const fsExit = useFullscreenExit();
  const compact = fullscreen && fsExit !== null;
  useEffect(() => (compact && fsExit ? fsExit.claim() : undefined), [compact, fsExit]);

  if (compact && fsExit) {
    return (
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-base font-bold">{title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {actions}
          <ExitButton onClick={fsExit.exit} />
        </div>
      </header>
    );
  }
  return (
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0 flex-1 basis-64">
        <h1 className="text-xl font-bold">{title}</h1>
        {subtitle && (
          <p className="truncate text-sm text-fg-muted" title={typeof subtitle === 'string' ? subtitle : undefined}>
            {subtitle}
          </p>
        )}
      </div>
      {actions}
    </header>
  );
}

function ExitButton({ onClick }: { onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex min-h-8 items-center gap-1.5 rounded border border-line-strong bg-surface px-3 text-xs font-semibold text-fg hover:bg-surface-muted max-md:min-h-10 ${FOCUS_RING}`}
    >
      <Icon name="minimize" className="size-4" />
      {t.layout.fullscreen.exit}
    </button>
  );
}
