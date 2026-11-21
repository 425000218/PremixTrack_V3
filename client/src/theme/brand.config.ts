// MỘT NƠI cấu hình tên và logo của ứng dụng (AC-ALL-06.28). Thanh bên, ngăn kéo, trang Đăng nhập, tiêu đề tab đều đọc từ đây.
// Chữ có dấu tiếng Việt (dòng phụ đề `common.brandSubtitle`, câu giới thiệu `common.tagline`, tiêu đề tab `common.pageTitle`) nằm ở
// i18n/messages/common.ts vì AC-ALL-04.6 chỉ cho chữ Việt ở thư mục i18n; các chuỗi đó ghép từ `BRAND.name` nên đổi tên chỉ sửa MỘT dòng ở đây.
// Màu và bo góc ở theme/brand.css. Cách đổi từng thứ: docs/operations/doi-thuong-hieu.md.
// File THUẦN (không import gì) để test tĩnh nạp thẳng và so với client/index.html, client/public/theme-init.js.
export interface BrandLogoArt {
  src: string;
  width: number;
  height: number;
}

export interface BrandConfig {
  /** Tên ứng dụng (tên riêng, giữ nguyên ở cả hai ngôn ngữ). */
  name: string;
  /** Logo Trường ĐH Lạc Hồng: bản màu cho chủ đề Sáng, bản trắng cho chủ đề Tối; width/height = cỡ hiển thị mặc định (tỉ lệ đúng ảnh gốc). */
  logo: Record<'horizontal' | 'vertical', Record<'light' | 'dark', BrandLogoArt>>;
}

export const BRAND: BrandConfig = {
  name: 'PremixTrack',
  logo: {
    horizontal: {
      light: { src: '/brand/logo-lhu-ngang.png', width: 169, height: 40 },
      dark: { src: '/brand/logo-lhu-ngang-trang.png', width: 169, height: 40 },
    },
    vertical: {
      light: { src: '/brand/logo-lhu-doc.png', width: 180, height: 146 },
      dark: { src: '/brand/logo-lhu-doc-trang.png', width: 180, height: 146 },
    },
  },
};
