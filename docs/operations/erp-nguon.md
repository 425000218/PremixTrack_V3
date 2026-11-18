# Nguồn ERP giả lập (MOCK_SV): cấu hình nhiều nguồn và demo mất kết nối

Áp dụng: nút "Lấy từ ERP" ở Nạp dữ liệu (`AC-SUP-04.8` → `.15`) và chọn nguồn (`AC-SUP-04.24` → `.31`, chủ dự án duyệt 18/11/2026). Giá trị khóa **không** ghi vào repo hay tài liệu; chỉ ghi vào `.env` của máy chủ.

## 1. Một nguồn (như trước)
```env
ERP_BASE_URL=http://erp-mock:4100
ERP_API_KEY=<khóa X-API-Key của MOCK_SV>
```
Thành nguồn có mã `default`, nhãn "ERP" (đổi nhãn bằng `ERP_LABEL=`). Giao diện hiện dòng "Nguồn: ERP (erp-mock:4100)", không có ô chọn.

## 2. Nhiều nguồn (hiện ô chọn nguồn từ 2 nguồn)
`ERP_SOURCES` là danh sách mã (viết thường, `a-z 0-9 _ -`, tối đa 32 ký tự, tối đa 5 nguồn, nguồn đầu là mặc định). Với mỗi mã, biến viết hoa và `-` thành `_`:
```env
ERP_SOURCES=erp-mock,erp-offline
ERP_SOURCE_ERP_MOCK_LABEL=ERP giả lập (MOCK_SV)
ERP_SOURCE_ERP_MOCK_URL=http://erp-mock:4100
ERP_SOURCE_ERP_MOCK_KEY=<khóa X-API-Key của MOCK_SV>
ERP_SOURCE_ERP_OFFLINE_LABEL=ERP mất kết nối (demo)
ERP_SOURCE_ERP_OFFLINE_URL=http://erp-offline.invalid:4100
ERP_SOURCE_ERP_OFFLINE_KEY=khong-dung
```
- Nếu `ERP_BASE_URL` + `ERP_API_KEY` cũng có và hợp lệ, chúng thành nguồn `default` đứng **đầu** danh sách (trừ khi `ERP_SOURCES` đã có mã `default`). Muốn nguồn mặc định là `erp-mock` thì bỏ hai biến cũ.
- Nguồn thiếu URL hoặc khóa, URL không phải `http(s)`, có `user:pass`, query hoặc `#`, mã sai dạng hoặc trùng thì **bị bỏ** (server vẫn chạy). Không có nguồn hợp lệ nào = "chưa cấu hình ERP".
- Mỗi nguồn có khóa riêng; khóa của nguồn này không bao giờ gửi tới nguồn khác. Client (giao diện) chỉ gửi mã nguồn, không gửi URL hay khóa.
- Sửa `.env` xong phải khởi động lại container server.

## 3. Demo "ERP mất kết nối" mà không tắt MOCK_SV
Nguồn `erp-offline` ở trên trỏ tới `erp-offline.invalid`: tên miền `.invalid` luôn không phân giải được (RFC 2606), nên:
- Ô chọn nguồn ghi nguồn này **không phản hồi** (`reachable = false`, kiểm bằng `/health` timeout 3 giây).
- Bấm "Lấy từ ERP" với nguồn này: **424** (mã `ERP_UNREACHABLE`) "Không kết nối được ERP" (thông báo chung, không lộ địa chỉ; dùng 424 chứ không 502 vì Cloudflare thay phản hồi 5xx bằng trang HTML), không ghi gì. Chọn lại nguồn `erp-mock` thì lấy và nạp bình thường.
- Muốn demo **ERP chậm** (424 `ERP_TIMEOUT`) thì dùng một địa chỉ nhận kết nối nhưng không trả lời (ví dụ một cổng mở không có dịch vụ trả lời) và chờ `ERP_TIMEOUT_MS` (mặc định 15000 ms).

## 4. "Chi tiết kết nối" (chỉ ADMIN)
Sau khi xem trước hoặc ghi từ ERP, tài khoản có `system-config.edit` (ADMIN) thấy mục gập "Chi tiết kết nối": địa chỉ gốc của nguồn và các lời gọi vừa chạy (phương thức, đường dẫn đầy đủ kèm query, mã HTTP, ms, kích thước, SHA-256). Tài khoản khác (ví dụ PLANNER) vẫn lấy và nạp được nhưng không thấy mục này, và phản hồi API không có trường `connection`. Không có khóa, header hay nội dung trả về.

## 5. Kiểm nhanh sau khi sửa `.env`
1. Đăng nhập ADMIN, mở Nạp dữ liệu → tab "Bộ ngày chốt": thấy ô chọn nguồn (từ 2 nguồn).
2. Chọn "ERP giả lập", ngày xuất mới nhất, "Lấy từ ERP": xem trước đủ 5 loại; mở "Chi tiết kết nối".
3. Chọn "ERP mất kết nối (demo)": báo không kết nối được, không ghi gì.

## 6. Nguồn qua IP LAN hoặc Cloudflare Tunnel
```env
ERP_SOURCE_ERP_LAN_URL=http://192.168.1.201:4100
ERP_SOURCE_ERP_TUNNEL_URL=https://<host-cua-tunnel>
```
- IP nội bộ và `https://` có host thường đều qua kiểm cấu hình; mỗi nguồn khóa `X-API-Key` riêng.
- Nguồn đứng sau **Cloudflare Access**: server chỉ gửi `X-API-Key`, **chưa** gửi `CF-Access-Client-Id/Secret`; cần bypass Access cho đường dẫn `/api/erp/v1/*` (đã có khóa) hoặc đề nghị thêm hỗ trợ service token.
- Lỗi của nguồn là **424** (`ERP_UNREACHABLE`, `ERP_TIMEOUT`, `ERP_BAD_RESPONSE`, `ERP_AUTH_REJECTED`), không 502/504, để Cloudflare không thay bằng trang HTML.
