// Đường dẫn "Nhóm › Trang" ở thanh trên (AC-LAY-02.1, .2). Mục cuối là trang hiện tại (`aria-current="page"`); dưới 900px chỉ còn tên trang.
// Nhóm không có route nên là chữ thường; các cấp trước trang cuối là liên kết khi có route.
import { Link, useLocation } from 'react-router-dom';
import { useI18n } from '../i18n';
import { buildBreadcrumb } from './breadcrumbTrail';

const FOCUS_RING = 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary';

export function Breadcrumb() {
  const { t } = useI18n();
  const { pathname } = useLocation();
  const crumbs = buildBreadcrumb(pathname);
  if (crumbs.length === 0) return <div className="min-w-0 flex-1" />;
  return (
    <nav aria-label={t.layout.breadcrumb} className="min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-2 text-sm text-fg-muted">
        {crumbs.map((c, i) => {
          const last = i === crumbs.length - 1;
          const text = c.kind === 'group' ? t.layout.groups[c.group] : t.layout.menu[c.label];
          return (
            <li key={i} className={`flex min-w-0 items-center gap-2 ${last ? '' : 'max-[899px]:hidden'}`}>
              {i > 0 && (
                <span aria-hidden="true" className="max-[899px]:hidden">
                  ›
                </span>
              )}
              {c.kind === 'page' && c.current ? (
                <span aria-current="page" className="truncate font-medium text-fg">
                  {text}
                </span>
              ) : c.kind === 'page' ? (
                <Link to={c.to} className={`truncate hover:underline ${FOCUS_RING}`}>
                  {text}
                </Link>
              ) : (
                <span className="truncate">{text}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
