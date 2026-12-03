// Cụm nút tiện ích: nút chủ đề và nút ngôn ngữ cùng cỡ (AC-ALL-04.2, AC-ALL-05.2, AC-LAY-06.2). Dùng ở chân thanh bên (đầy đủ: nằm ngang;
// dải biểu tượng `vertical`: xếp dọc), chân ngăn kéo và góc trang Đăng nhập.
// 03/12/2026: ở thanh bên đầy đủ và ngăn kéo (`fill`) hai nút chia đều bề ngang, cao 40px; khoảng giữa bằng lề của mục menu (8px).
import { LanguageSwitch } from '../i18n';
import { ThemeToggle } from '../theme';

export function UtilityCluster({ vertical = false, fill = false }: { vertical?: boolean; fill?: boolean }) {
  return (
    <div className={fill ? 'flex w-full gap-2 [&>button]:w-auto [&>button]:flex-1 md:[&>button]:h-10' : `inline-flex items-center gap-1.5 ${vertical ? 'flex-col' : ''}`}>
      <ThemeToggle />
      <LanguageSwitch />
    </div>
  );
}
