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
Sau khi xem trước hoặc ghi từ ERP, tài khoản có `system-config.edit` (ADMIN) thấy mục gập "Chi tiết kết nối": địa chỉ gốc của nguồn và các lời gọi vừa chạy (phương thức, đường dẫn đầy đủ kèm query, mã HTTP, ms, kích thước, **X-Request-Id**, SHA-256). Tài khoản khác (ví dụ PLANNER) vẫn lấy và nạp được nhưng không thấy mục này, và phản hồi API không có trường `connection`. Không có khóa, header hay nội dung trả về.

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
- Nguồn đứng sau **Cloudflare Access**: dùng Service Token, xem mục 7 (đã hỗ trợ từ B3c, `AC-SUP-04.32` → `.39`).
- Lỗi của nguồn là **424** (`ERP_UNREACHABLE`, `ERP_TIMEOUT`, `ERP_BAD_RESPONSE`, `ERP_AUTH_REJECTED`), không 502/504, để Cloudflare không thay bằng trang HTML.

## 7. Nguồn sau Cloudflare Access bằng Service Token (B3c)
Dùng khi MOCK_SV được công bố qua Cloudflare Tunnel (ví dụ `https://erp.example.com` → tunnel → `http://192.168.1.201:4100`) và tên miền nằm sau Cloudflare Access (chính sách người dùng như `Only_Me`). Máy chủ V3 không đăng nhập được bằng trình duyệt, nên dùng **Service Token**.

**Tạo Service Token và chính sách trên Cloudflare Zero Trust**
1. Zero Trust → Access → Service Auth (hoặc Access → Service credentials) → **Create Service Token**; đặt tên (ví dụ `premixtrack-v3`), chọn thời hạn. **Sao chép ngay Client ID và Client Secret** (Client Secret chỉ hiện một lần).
2. Access → Applications → chọn ứng dụng của tên miền ERP (hoặc tạo ứng dụng riêng cho đường dẫn `api/erp/v1`) → thêm **chính sách** với hành động **Service Auth**, điều kiện **Service Token** = token vừa tạo. Chính sách chỉ cần phủ đường dẫn `api/erp/v1`; giữ chính sách người dùng cho phần còn lại.
3. Không dùng hành động Bypass nếu có thể: Service Auth vẫn bắt buộc token, còn `X-API-Key` của MOCK_SV là lớp thứ hai.

**Khai trong `.env` của máy chủ (chỉ ghi vào `.env`, không vào repo hay tài liệu)**
```env
ERP_SOURCES=erp-mock,erp-cloudflare
ERP_SOURCE_ERP_CLOUDFLARE_LABEL=ERP qua Cloudflare Tunnel
ERP_SOURCE_ERP_CLOUDFLARE_URL=https://erp.example.com
ERP_SOURCE_ERP_CLOUDFLARE_KEY=<khóa X-API-Key của MOCK_SV>
ERP_SOURCE_ERP_CLOUDFLARE_CF_ACCESS_ID=<Client ID>
ERP_SOURCE_ERP_CLOUDFLARE_CF_ACCESS_SECRET=<Client Secret>
```
- Phải có **đủ cả hai** biến `CF_ACCESS`; thiếu một biến, hoặc URL là `http://`, thì **nguồn bị bỏ** và server ghi một dòng log cảnh báo (chỉ mã nguồn và lý do, không giá trị). Không gửi token qua http.
- **Chỉ nguồn khai token** mới gửi hai header `CF-Access-Client-Id` và `CF-Access-Client-Secret` (ở mọi lời gọi, kể cả `/health`); nguồn khác (`erp-mock`, LAN) không bao giờ nhận. Nguồn `default` từ `ERP_BASE_URL`/`ERP_API_KEY` chưa có biến token: muốn dùng Cloudflare thì khai nguồn riêng như trên.
- Sửa `.env` xong khởi động lại container server.

**Khi Access chặn**: V3 không theo redirect; lỗi là **424 `ERP_GATEWAY_AUTH_REJECTED`** ("Cổng bảo mật Cloudflare Access từ chối truy cập tới ERP…"), khác `ERP_AUTH_REJECTED` (MOCK_SV từ chối `X-API-Key`). Nguyên nhân thường gặp: Client ID/Secret sai hoặc hết hạn, chính sách Service Auth chưa phủ `api/erp/v1`, token chưa được thêm vào chính sách. Nguồn hiện "không phản hồi" ở ô chọn nguồn.

**Kiểm nhanh**
1. ADMIN → Nạp dữ liệu → chọn nguồn "ERP qua Cloudflare Tunnel": ô chọn không ghi "không phản hồi".
2. "Lấy từ ERP" ngày xuất mới nhất: xem trước đủ 5 loại; mở "Chi tiết kết nối": địa chỉ gốc `https://…`, "Qua cổng Zero Trust: có", các lời gọi `GET /api/erp/v1/…` mã 200.
3. Thử cố ý token sai: phải ra câu "Cổng bảo mật Cloudflare Access từ chối…", không ghi gì.

## 8. Nguồn ghi: `ERP_WRITE_SOURCE` (Đồng ý tạo TO, Q-116)
Đọc file có thể lấy từ nhiều nguồn, nhưng **ghi** chỉ vào đúng một nguồn:
```env
ERP_WRITE_SOURCE=erp-mock
```
- Giá trị là mã một nguồn đã khai ở mục 1 hoặc 2 (nguồn từ `ERP_BASE_URL` có mã `default`). Người dùng không chọn được nguồn ghi.
- Trống hoặc không khớp nguồn hợp lệ nào: server vẫn chạy, log lúc khởi động có cảnh báo, nút Đồng ý trả 424 `ERP_NOT_CONFIGURED`. V3 không tự dùng nguồn đầu tiên.
- Đề nghị **đã từng gửi ERP** mà nay không có nguồn ghi thì Hủy và Hết hạn cũng trả 424, và đề nghị giữ SENT, vì không biết ERP đã có TO hay chưa (Q-108, AC-SUP-14.14). Đề nghị chưa gửi ERP vẫn Hủy, Hết hạn được.
- Demo mất kết nối: đổi biến này sang `erp-offline` rồi khởi động lại server; trỏ lại nguồn thật và bấm Đồng ý lại sẽ không tạo TO trùng.
- Tắt nhanh tính năng: xóa biến này rồi khởi động lại server (plan `TASK-tao-to` mục 12).
- Timeout dùng chung `ERP_TIMEOUT_MS`. V3 không theo redirect, khóa chỉ nằm ở header `X-API-Key`, log và nhật ký không ghi URL, khóa hay thân phản hồi của ERP.

## 9. Mã tương quan `X-Request-Id` (AC-SUP-04.40)
Mọi lời gọi V3 → ERP (đọc file, `/health`, ghi TO, gửi và tra đề nghị mua) gửi header `X-Request-Id` là một UUID mới cho mỗi lời gọi. MOCK_SV ghi cùng mã vào nhật ký request/response của nó, nên khi demo đặt hai bên cạnh nhau:
- Nạp từ ERP: mục "Chi tiết kết nối" (mục 4) có cột X-Request-Id cạnh đường dẫn, mã HTTP, ms.
- Đề nghị mua: khung chi tiết hiện X-Request-Id của lần tra hoặc gửi gần nhất; nhật ký hệ thống (`purchase-request.erp-send`) ghi mã của mỗi lần gửi.
- Không ghi khóa, không ghi thân phản hồi.

## 10. Gửi đề nghị mua sang ERP (AC-SUP-07.21 → .30)
V3 **chỉ gửi thông tin** đề nghị để người mua tạo PO trên ERP; V3 không tạo PO và không tự chuyển đề nghị sang "Đã có PO". PO về V3 qua file PO Pending (ghi mã đề nghị ở ghi chú PO) và khớp như cũ (BR-27b, BR-27a).

Hợp đồng đã chốt với MOCK_SV (29/11/2026, dùng nguồn ghi ở mục 8):
- `POST /api/erp/v1/purchase-requests`, header `X-API-Key`, `X-Request-Id`, thân `{ requestCode, site, vendorAccount, lines: [{ itemCode, qty }], needDate, note? }` với site = mã nhà máy, vendorAccount = mã NCC, itemCode = mã NL, qty = số kg, needDate = ngày cần (`YYYY-MM-DD`).
  - 201 `{ request: { requestCode, status: "RECEIVED", receivedAt, site, vendorAccount, lines, needDate, poNo: null } }`.
  - Cùng mã, cùng nội dung → 200 `idempotentReplay: true` (V3 hiện "đã có từ trước").
  - Cùng mã, khác nội dung → 409 `REQUEST_CODE_REUSED` (V3 hiện "cần xử lý tay").
  - Lỗi: JSON `{ error, code, details? }`.
- `GET /api/erp/v1/requests/{PR…}` → `{ request: { …, status: "RECEIVED" | "PO_CREATED", poNo } }`; không có → 404.

Cách V3 dùng:
- Bấm "Xác nhận tạo" ở tab Gợi ý: đề nghị tạo trong V3 như cũ (SP, transaction không đổi), **sau đó** server gửi từng đề nghị sang ERP song song, mỗi lời gọi tối đa 5 s (hoặc `ERP_TIMEOUT_MS` nếu nhỏ hơn). Thông báo "Đã tạo" kèm dòng "ERP: đã gửi …, đã có từ trước …, chưa gửi được …" và lý do từng mã. ERP lỗi, quá giờ hay chưa cấu hình thì đề nghị **vẫn đã tạo**.
- Đề nghị thiếu NCC hoặc ngày cần: không gửi (ERP bắt buộc hai trường này), hiện lý do.
- Khung chi tiết đề nghị (tab Danh sách đề nghị) hỏi ERP trạng thái (timeout ~3 s): "ERP chưa có", "ERP đã nhận", "ERP đã có PO xxx", "Chưa rõ" (lỗi, quá giờ) hoặc "Chưa cấu hình ERP". Người có `purchase-request.create` thấy nút **Gửi ERP** khi đề nghị đang SENT và ERP chưa có (hoặc chưa rõ); gửi lại cùng mã không tạo trùng.
- Không lưu trạng thái gửi trong CSDL (không đổi schema): trạng thái luôn hỏi ERP lúc mở khung chi tiết.
- `ERP_WRITE_SOURCE` trống: không gửi, hiện "Chưa cấu hình ERP"; tạo đề nghị vẫn bình thường.
