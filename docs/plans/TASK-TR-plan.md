# TASK-TR — Đề nghị điều chuyển giữa các nhà máy (F09)

Lập ngày 16/11/2026. Chủ dự án yêu cầu "làm đủ luồng" và chọn trực tiếp bốn điểm nghiệp vụ cùng ngày. **Chưa code.** Story US-SUP-13 (`AC-SUP-13.1 → .11`), quy tắc BR-60 → BR-66, flow UF-17, Gói module M14.

## 1. Vì sao và phạm vi

Hiện bản 3 chỉ tra cứu TO nạp từ D365 (M10, BR-42 → BR-47). Khi một nhà máy thiếu nguyên liệu, hệ thống chỉ gợi ý mua, dù nhà máy khác có thể đang dư đúng nguyên liệu đó. Chức năng mới: đề xuất nguồn điều chuyển, tạo đề nghị, xuất Excel cho người tạo TO trên D365, khớp lại với TO thật.

Không làm: tạo TO trong D365; chia lượng tối ưu giữa nhiều nhà máy cho; tính tải xe; tự động tạo đề nghị; tính đề nghị vào tồn hay dự phóng (chỉ TO thật mới tính, BR-20).

## 2. Quyết định của chủ dự án (16/11/2026)

| Điểm | Chọn | Quy tắc |
|---|---|---|
| Nhà máy cho được cho bao nhiêu | Giữ trên ngưỡng Cảnh báo của chính nó | BR-60 |
| Số kg đề xuất | min(thiếu của bên nhận theo BR-25a, dư của bên cho) | BR-61 |
| Thời gian vận chuyển | Một số chung `TransferLeadDays`, mặc định 2 ngày | BR-64 |
| Ai tạo | PLANNER (và ADMIN) tạo, đổi trạng thái, xuất; FACTORY, VIEWER chỉ xem | BR-66 |
| Trừ vào gợi ý mua | Có | BR-62 |

Còn mở, không chặn: Q-079 (nhà máy cho NO_DEMAND: mặc định không là nguồn), Q-080 (file TO có cột ghi chú không: mặc định khớp theo nguyên liệu + tuyến + thời điểm nạp).

## 3. Tham khảo

- frePPLe: lệnh điều chuyển đi qua đề xuất → duyệt → xác nhận; người lập kế hoạch xuất lệnh đề xuất sang ERP, lần đồng bộ sau lệnh quay về ở trạng thái xác nhận. Lấy: tách "đề nghị của hệ thống" với "TO thật", nối bằng bước xác nhận.
- ERPNext: phiếu yêu cầu vật tư có mục đích "mua" hoặc "chuyển kho", quy tắc tồn tối thiểu theo kho chọn hành động kế tiếp. Lấy: một cặp thiếu có hai hướng xử lý (mua, điều chuyển) và hai hướng phải trừ lẫn nhau (BR-62).
- Odoo: kho đích khai báo nguồn tiếp tế, phiếu chuyển ghi lại quy tắc sinh ra nó, có kho trung chuyển. Lấy: lưu nguồn gốc (mã đề nghị ↔ số TO), có thời gian vận chuyển.
- Trong dự án: Đề nghị mua (BR-27 → BR-27b, `fact_Purchase_Request`, `server/src/modules/purchase-request/`) là khung để soi: mã, bốn trạng thái, đổi tay, gợi ý khớp rồi xác nhận, xuất Excel.

## 4. Thiết kế dữ liệu (phác thảo; DDL thật soạn ở task TR-DB bằng skill `change-database`)

Bảng mới `dbo.fact_Transfer_Request` (giữ kiểu đặt tên của `fact_Purchase_Request`):

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `TransferRequestID` | INT IDENTITY | PK |
| `RequestCode` | NVARCHAR(30) NOT NULL | UNIQUE, `TRyyMMdd-nnn` |
| `RequestDate` | DATE NOT NULL | ngày tạo theo `APP_TIMEZONE`, app truyền vào (G9) |
| `FromFactoryID`, `ToFactoryID` | INT NOT NULL | FK `dim_Factory`; CHECK khác nhau |
| `MaterialID` | INT NOT NULL | FK `dim_Material` |
| `RequestedQtyKg` | DECIMAL(18,0) NOT NULL | CHECK > 0 |
| `NeedByDate` | DATE NOT NULL | CHECK ≥ `RequestDate` |
| `RequestStatus` | NVARCHAR(10) NOT NULL | DEFAULT `SENT`; CHECK IN (SENT, MATCHED, EXPIRED, CANCELLED) |
| `MatchedTransferNumber` | NVARCHAR(30) NULL | CHECK: MATCHED thì phải có |
| `CreatedBy` | INT NOT NULL | FK `sys_User` |
| `CreatedAt` | DATETIME2(0) NOT NULL | DEFAULT `SYSUTCDATETIME()` |

Chỉ mục: theo (`ToFactoryID`, `MaterialID`, `RequestStatus`) và (`FromFactoryID`, `MaterialID`, `RequestStatus`) cho phép tính tổng SENT; UNIQUE có lọc trên `MatchedTransferNumber` khi MATCHED (một TO chỉ gắn một đề nghị). Kiểm execution plan khi có số đo (không thêm chỉ mục khi chưa đo, `rules.md`).

`cfg_System`: thêm `TransferLeadDays TINYINT NOT NULL DEFAULT 2`, CHECK 0 → 30.

Quyền: 4 dòng `transfer-request.*` và gán vai trò (ADMIN, PLANNER đủ 4; FACTORY, VIEWER chỉ `view`).

Cập nhật kèm: `database/schema/PremixTrack_V3_Schema.sql`, ERD, `database/baseline.json` (số CHECK, FK, UNIQUE; G2). Không dùng hàm chỉ có ở SQL Server 2022 (G10). Chạy bằng `sqlcmd -f 65001` (G1). **Mọi lệnh ghi lên SQL Server chờ chủ dự án duyệt từng lệnh.**

## 5. Thiết kế tính toán (domain, G3, G4)

`server/src/modules/transfer-request/domain/transferSuggestion.ts`, hàm thuần, không gọi thời gian hệ thống:

1. Vào: vị thế đã tính của nguyên liệu M ở mọi nhà máy tại ngày chốt (dùng lại hàm domain của `position`: tồn khả dụng BR-03, tiêu hao/ngày BR-08, ngưỡng hiệu lực; không viết lại), tổng đề nghị điều chuyển SENT theo từng cặp (đi và đến), lượng BR-25a của cặp nhận.
2. dư(D) theo BR-60; thiếu(R) theo BR-61; đề xuất = min, phần nguyên kg; bỏ dòng bằng 0; xếp dư giảm dần.
3. Gợi ý mua (module `purchase-request`): thêm số hạng trừ theo BR-62 ở đúng hàm đang tính BR-25a; test đáp án tính tay mới.

SP chỉ trả dữ liệu thô và tổng theo trạng thái; không có phép nhân chia nghiệp vụ trong SQL.

## 6. Chia task (mỗi task một nhánh, một PR)

| Task | Nội dung | Điều kiện |
|---|---|---|
| TR-DOC (PR này) | BR-60 → BR-66, quyền, US-SUP-13, UF-17, M14, đặc tả 5.10, truy vết, Q-079, Q-080, plan này | — |
| TR-DB | Migration 009, 6 SP mới, sửa 2 SP, schema + ERD + baseline, test SQL tĩnh và `test:db` | Chủ dự án duyệt và chạy từng lệnh SQL; `test:db` chạy ở máy, ghi số ca PASS vào PR |
| TR-API | Module `transfer-request` (controller, DTO, service, domain, repository), sửa domain gợi ý mua (BR-62), cấu hình, Swagger, e2e | TR-DB đã chạy trên `PremixTrack_V3` |
| TR-UI | Mục "Nguồn điều chuyển" và "Đề nghị điều chuyển đang gửi" ở chi tiết cặp, tab ở màn Điều chuyển, hộp tạo, đổi trạng thái, khớp TO, xuất Excel, ô cấu hình; VI / EN, sáng / tối, 375 / 768 / 1280 px | TR-API |

Thứ tự bắt buộc: SP → API → giao diện (`AGENTS.md`). TR-API và TR-UI không chạy song song với nhau; TR-DB có thể soạn trong lúc chờ duyệt PR tài liệu.

## 7. Rủi ro

- **Thời hạn:** lịch dự án ghi đóng băng code 20/11/2026. Ba task code nối tiếp, trong đó TR-DB phụ thuộc chủ dự án duyệt và chạy SQL. Phiên điều phối đã nêu rủi ro này ngày 16/11/2026 và đề nghị chia hai bước; chủ dự án chọn làm đủ luồng. Nếu tới 19/11 TR-API chưa xong thì dừng ở mức đã merge, không merge dở.
- **BR-62 đổi số đang dùng:** gợi ý mua giảm khi có đề nghị điều chuyển SENT. Cần test đáp án tính tay và kiểm lại Danh sách cần mua, cờ liên quan.
- **Lộ tồn của nhà máy khác:** đề xuất nguồn chỉ cho phạm vi ALL (BR-66); e2e phải có ca FACTORY → 403.
- **Khớp TO thiếu khóa chắc chắn (Q-080):** có thể có nhiều ứng viên; vì vậy chỉ gợi ý, người dùng xác nhận, một TO chỉ gắn một đề nghị.
- **Đề nghị không tự hết hạn:** đề nghị SENT bị quên sẽ trừ mãi vào gợi ý mua và vào dư của nhà máy cho; màn danh sách cần hiện tuổi đề nghị để người dùng dọn (ghi vào AC giao diện khi làm TR-UI nếu chủ dự án đồng ý).

## 8. Xong khi

Cả 11 AC có test mang mã AC và đạt; `npm test`, hai bản build, `test:db` (ghi số ca) qua; G1 → G10 đối chiếu ở từng PR; đã đi thử trên production bằng tài khoản PLANNER, FACTORY, VIEWER sau deploy; tài liệu (truy vết, Gói module, tiến độ) cập nhật.
