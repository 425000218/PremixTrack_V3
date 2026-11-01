# Ảnh chụp từ Playwright MCP

Thư mục này chứa ảnh chụp màn hình khi agent kiểm giao diện bằng Playwright MCP (bằng chứng cho mục "kiểm tay giao diện" của `verify-change`).

## Quy ước

- Mọi ảnh, snapshot, log do Playwright MCP sinh ra nằm ở đây, **không để ở thư mục gốc dự án**.
- Cấu hình: `.mcp.json` (cục bộ, bị `.gitignore`) có `--output-dir docs/playwright-mcp`. Máy mới thì thêm cờ này vào `args` của server `playwright`, rồi khởi động lại MCP (đóng và mở lại phiên).
- Khi gọi `browser_take_screenshot`, chỉ truyền **tên file tương đối** (ví dụ `kq-admin.png`), không truyền đường dẫn thư mục: công cụ tự lưu vào thư mục đầu ra.
- Đặt tên: `kq-<vai trò hoặc màn hình>.png` (ví dụ `kq-demo_planner.png`).
- Khi Playwright MCP không kết nối được, agent có thể dùng trình duyệt tích hợp của Claude (`Claude_Browser`): công cụ này trả ảnh `.jpg` nên được chép vào đây với đuôi `.jpg` (ví dụ `kq-refresh-*.jpg`, 01/11/2026). Đuôi file không ảnh hưởng gì: không test, CI hay tài liệu nào đọc ảnh theo đuôi; chỉ khác quy ước đặt tên `.png` ở trên.
- Sau mỗi lần chụp, kiểm ảnh nằm đúng thư mục này; nằm ở gốc dự án thì chuyển vào đây.
- Không chụp màn hình có mật khẩu, token hoặc dữ liệu thật chưa ẩn danh.
