// Logo Trường ĐH Lạc Hồng (AC-ALL-06.9). Ảnh gốc nền trắng, có lề trắng rộng, nên: (1) luôn đặt trong ô nền `logo-bg` (trắng ở cả hai chủ đề, không chìm ở chế độ Tối);
// (2) cắt lề bằng object-fit: cover trong ô có tỉ lệ cố định để chữ đủ lớn. Chỉ có bản raster (webp) nên không phóng to quá cỡ ô dưới đây; cần bản SVG để sắc nét hơn.
import { useI18n } from '../i18n';

type Variant = 'horizontal' | 'vertical';

// width/height khai báo theo cỡ hiển thị mặc định (không nhảy bố cục); lớp Tailwind đặt đúng cỡ đó.
const VARIANTS: Record<Variant, { src: string; width: number; height: number; box: string }> = {
  horizontal: { src: '/brand/logo-lhu-ngang.webp', width: 192, height: 48, box: 'h-12 w-48' },
  vertical: { src: '/brand/logo-lhu-doc.webp', width: 224, height: 140, box: 'h-[140px] w-56' },
};

export function BrandLogo({ variant = 'horizontal' }: { variant?: Variant }) {
  const { t } = useI18n();
  const v = VARIANTS[variant];
  return (
    <span className={`inline-flex shrink-0 overflow-hidden rounded border border-line bg-logo-bg ${v.box}`}>
      <img src={v.src} width={v.width} height={v.height} alt={t.layout.logoAlt} decoding="async" className="size-full object-cover" />
    </span>
  );
}
