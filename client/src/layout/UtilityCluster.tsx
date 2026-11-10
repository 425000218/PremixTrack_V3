// Cụm nút tiện ích: VI/EN và Theo máy/Sáng/Tối gom một chỗ (AC-ALL-04.2, AC-ALL-05.6). Dùng ở chân thanh bên (đầy đủ: nằm ngang; dải biểu tượng: xếp dọc) và góc trang Đăng nhập.
import { LanguageSwitch } from '../i18n';
import { ThemeToggle } from '../theme';

export function UtilityCluster({ onBar = false, vertical = false }: { onBar?: boolean; vertical?: boolean }) {
  return (
    <div className={`inline-flex items-center gap-1.5 ${vertical ? 'flex-col' : ''}`}>
      <LanguageSwitch onBar={onBar} vertical={vertical} />
      <ThemeToggle onBar={onBar} vertical={vertical} />
    </div>
  );
}
