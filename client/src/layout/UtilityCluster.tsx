// Cụm nút tiện ích: nút chủ đề và nút ngôn ngữ cùng cỡ (AC-ALL-04.2, AC-ALL-05.2, AC-LAY-06.2). Dùng ở chân thanh bên (đầy đủ: nằm ngang;
// dải biểu tượng `vertical`: xếp dọc), chân ngăn kéo và góc trang Đăng nhập.
import { LanguageSwitch } from '../i18n';
import { ThemeToggle } from '../theme';

export function UtilityCluster({ vertical = false }: { vertical?: boolean }) {
  return (
    <div className={`inline-flex items-center gap-1.5 ${vertical ? 'flex-col' : ''}`}>
      <ThemeToggle />
      <LanguageSwitch />
    </div>
  );
}
