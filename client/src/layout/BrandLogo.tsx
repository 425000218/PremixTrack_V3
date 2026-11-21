// Logo Trường ĐH Lạc Hồng (AC-ALL-06.9). Ảnh PNG nền trong suốt, cắt sát, nên đặt thẳng lên nền Header/trang, không cần ô đỡ.
// Chế độ Sáng dùng bản màu, chế độ Tối dùng bản chim vàng, chữ trắng, cùng bố cục bản màu (chữ xanh/đỏ không đủ tương phản trên nền tối; AC-ALL-06.32).
// Chọn theo chủ đề hiệu lực (useTheme) nên mỗi lần chỉ tải một ảnh; width/height đúng tỉ lệ ảnh gốc để không nhảy bố cục.
import { useI18n } from '../i18n';
import { useTheme } from '../theme';
import { BRAND } from '../theme/brand.config';

type Variant = 'horizontal' | 'vertical';

// Đường dẫn và cỡ ảnh nằm ở theme/brand.config.ts (một nơi cấu hình thương hiệu, AC-ALL-06.28).
// Cỡ hiển thị theo từng ảnh (tỉ lệ khác nhau nên width/height khai báo riêng, đổi chủ đề không nhảy bố cục):
// ngang cao 40px (1522×360 → 169×40); dọc rộng 180px (cả hai bản 180×146). `h-auto max-w-full` giữ tỉ lệ khi màn hẹp.

/** `height` (px) = cỡ thu nhỏ cho thanh bên/thanh trên (AC-LAY-02.3): khung và ảnh cao đúng số đó, bề rộng theo tỉ lệ; bỏ trống = cỡ gốc. */
export function BrandLogo({ variant = 'horizontal', height }: { variant?: Variant; height?: number }) {
  const { t } = useI18n();
  const { effective } = useTheme();
  const set = BRAND.logo[variant];
  const art = set[effective === 'dark' ? 'dark' : 'light'];
  // Khung cao cố định bằng bản cao hơn (AC-ALL-06.22): hai bản cùng 146px; đổi chủ đề không làm phần bên dưới (form đăng nhập) dịch.
  const frameHeight = height ?? Math.max(set.light.height, set.dark.height);
  return (
    <span className="flex max-w-full shrink-0 items-center justify-center" style={{ height: frameHeight }}>
      <img
        src={art.src}
        width={height ? Math.round((art.width * height) / art.height) : art.width}
        height={height ?? art.height}
        alt={t.layout.logoAlt}
        decoding="async"
        className="h-auto max-h-full max-w-full object-contain"
        style={height ? { height, width: 'auto' } : undefined}
      />
    </span>
  );
}
