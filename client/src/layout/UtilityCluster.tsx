// Cụm tiện ích: giao diện và ngôn ngữ (AC-ALL-04.2, AC-ALL-05.2, AC-ALL-07.27). Dùng ở chân thanh bên, chân ngăn kéo và góc trang Đăng nhập:
// một hàng, công tắc giao diện bên trái, ngôn ngữ bên phải; `middle` (thanh bên đầy đủ: nút thu gọn / mở tất cả, AC-ALL-07.26) nằm giữa và
// không đẩy hai công tắc (`justify-between` giữ chúng ở hai mép dù có hay không có nút giữa). Dải biểu tượng (`vertical`): hai nút gọn xếp dọc.
import type { ReactNode } from 'react';
import { LanguageSwitch } from '../i18n';
import { ThemeToggle } from '../theme';

export function UtilityCluster({ vertical = false, middle = null }: { vertical?: boolean; middle?: ReactNode }) {
  return (
    <div className={vertical ? 'inline-flex flex-col items-center gap-1.5' : 'flex w-full items-center justify-between gap-2'}>
      <ThemeToggle compact={vertical} />
      {middle}
      <LanguageSwitch compact={vertical} />
    </div>
  );
}
