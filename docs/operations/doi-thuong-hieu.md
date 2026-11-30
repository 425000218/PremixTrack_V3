# Đổi thương hiệu giao diện

Mọi thứ về màu, hình dáng, tên và logo nằm ở **hai file**; thành phần giao diện chỉ dùng tên vai trò nên không sửa từng màn (AC-ALL-06.27, .28).

| Muốn đổi | Sửa ở | Cách |
|---|---|---|
| Màu chính của trường (xanh, đỏ, vàng; sáng và tối) | `client/src/theme/brand.css`, khối `=== TẦNG GỐC ===` | Sửa `--brand-blue`, `--brand-red`, `--brand-yellow` và bản `-dark`. Phải qua test tương phản `brandTokens.test.ts`. |
| Màu nào dùng cho nút, mục đang chọn, nhấn | `brand.css`, khối `=== TẦNG VAI TRÒ ===` | Sửa một dòng, ví dụ `--primary: var(--brand-red)`. |
| Độ bo góc | `brand.css`, khối `@theme` | `--radius-card` (thẻ, bảng, hộp thoại; 12px), `--radius-control` (nút, ô nhập, mục menu; 8px), `--radius-chip` (nhãn nhỏ; 6px), `--radius-pill` (chấm, ảnh đại diện). |
| Bóng | `brand.css`, khối `@theme` và `:root.dark` | `--shadow-card` (thẻ đứng yên), `--shadow-lift` (rê chuột, hộp nổi). |
| Nền trang | `brand.css`, `--page` | Màu đặc. Quầng sáng `--page-glow` đã bỏ ngày 30/11/2026 (D2, AC-ALL-06.27); không thêm lại gradient trang trí. |
| Hàng vừa cập nhật | `brand.css`, `--row-flash` | Màu đầu của hiệu ứng `row-flash` (index.css): vàng thương hiệu 35% trên bề mặt, tự theo sáng/tối. |
| Chuyển động | `client/src/index.css`, khối `@theme static` | `--ease-out`, `--ease-in-out`, `--dur-fast` 120ms, `--dur-base` 200ms, `--dur-slow` 320ms (AC-ALL-06.35). |
| Tên ứng dụng | `client/src/theme/brand.config.ts`, `BRAND.name` | Một dòng; thanh bên, Đăng nhập, tiêu đề tab đọc từ đây. Nếu đổi, sửa cả `<title>` trong `client/index.html` và chuỗi EN trong `client/public/theme-init.js` (test `brandRestyle.test.ts` báo nếu lệch). |
| Dòng phụ đề, câu giới thiệu | `client/src/i18n/messages/common.ts` (`brandSubtitle`, `tagline`) | Chữ có dấu tiếng Việt chỉ được nằm ở thư mục i18n. |
| Logo | `brand.config.ts` (`BRAND.logo`) và file ảnh ở `client/public/brand/` | Bốn ảnh PNG nền trong suốt: ngang/dọc × màu (Sáng)/trắng (Tối); khai đúng `width`, `height`. |
| Phông | `brand.css`, khối `=== FONT ===` | Roboto tự lưu ở `client/public/fonts/`. |

Quy tắc: không ghi mã màu hay số px ở file khác (test chặn). Sau khi đổi: `npm test` ở `server/`, `npm run build` ở `client/`, rồi xem hai chủ đề Sáng và Tối.
