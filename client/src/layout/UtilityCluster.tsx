// Cụm nút tiện ích: VI/EN và Theo máy/Sáng/Tối gom một chỗ (AC-ALL-04.2, AC-ALL-05.6). Dùng ở Header và góc trang Đăng nhập.
import { LanguageSwitch } from '../i18n';
import { ThemeToggle } from '../theme';

export function UtilityCluster({ onBar = false }: { onBar?: boolean }) {
  return (
    <div className="inline-flex items-center gap-1.5">
      <LanguageSwitch onBar={onBar} />
      <ThemeToggle onBar={onBar} />
    </div>
  );
}
