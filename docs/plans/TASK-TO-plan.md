# TASK-TO — Màn hình tra cứu Điều chuyển nội bộ (TO)

Ngày: 24/10/2026 · Trạng thái: **đã duyệt 24/10/2026** (mục 2: chốt theo đề xuất; T4 để mặc định không hiển thị hao hụt). Đã code trên nhánh `feat/to-tra-cuu`; chưa chạy `test:db` và chưa nghiệm thu trên trình duyệt (xem mục 11).
Vị trí trong kế hoạch: task riêng, không thay thế bước 5 (F03b). Đánh số bước khi chủ dự án chốt thứ tự (xem mục 9).
Nguồn: `docs/chuyen-giao/DAC-TA-NGHIEP-VU-PREMIXTRACK.md` (BR-15c, BR-15d, BR-19a, BR-20, BR-20a, BR-31, BR-32, BR-34, mục 3.4, 8.4); `database/schema/PremixTrack_V3_Schema.sql` mục 5.2 (`fact_Internal_Transfer`); `docs/domain/business-rules.md` (BR-19a, BR-20, BR-20a, BR-41) và `docs/tasks/TASK-011.md` của FE (chỉ đọc, làm đáp án cho hành vi nạp); `skill.md` mục 3, 4, 5, 6, 8; `.skill/skill.md` mục 8 (phân trang, sắp xếp, lọc, tìm).

## 1. Mục tiêu và phạm vi

**Mục tiêu:** người có quyền tra cứu được TO: tìm, lọc, xem chi tiết từng TO, biết TO nào đang đi đường và đã đi bao lâu.

- **Trong:**
  - Danh sách TO theo dòng (TO, nguyên liệu) với lọc, tìm, sắp xếp, phân trang.
  - Chi tiết một TO: đầu trang và bảng các nguyên liệu trong TO.
  - Liên kết từ chi tiết sang Vị thế của cặp kho đến và nguyên liệu.
  - Phân quyền theo mã quyền mới `transfer.view` và phạm vi nhà máy.
- **Ngoài phạm vi:**
  - Sửa, xóa TO. Dữ liệu chỉ đổi qua nạp file (BR-46).
  - Lịch sử TO theo từng ngày chốt. Hệ thống chỉ giữ bản mới nhất (BR-42).
  - Xuất Excel danh sách TO (có thể làm sau, không nằm trong đặc tả 5.x).
  - Kiểm TO với kế hoạch giao. Đặc tả không có quy tắc này.
  - Hiển thị hao hụt `ScrappedQtyKg` (mục 2, điểm 4 chưa chốt).
  - Thay đổi nạp file TO (bộ 5 file, bước 5 và `CommitDailySetService` đã có).

## 2. Quyết định

Năm điểm đã được chủ dự án chốt theo đề xuất ngày 24/10/2026. Điểm 4 không có đề xuất riêng trong bản đề xuất trước, nên bản plan này giữ mặc định an toàn: **không hiển thị hao hụt**, chờ chủ dự án chốt.

| # | Nội dung | Quyết định |
|---|---|---|
| T1 | Đơn vị hiển thị danh sách | **Theo dòng (TO, nguyên liệu).** Chi tiết gộp theo số TO |
| T2 | Quyền xem | Mã mới `transfer.view`. ADMIN, PLANNER, VIEWER: xem tất cả. FACTORY: theo phạm vi (BR-45). Đây là đề xuất, khác bảng quyền FE cập nhật 23/10 (VIEWER không có `position.view`); xem mục 9 |
| T3 | Ngưỡng "đi đường lâu" | **N = 7 ngày**, lưu trong `cfg_System` (tham số mới, mục 6). Chỉ hiển thị cờ |
| T4 | Ý nghĩa `ScrappedQtyKg` | **Đã chốt (25/10/2026, BR-47).** Không hao hụt trong phạm vi dự án (xuất = nhận), không hiển thị cột này. `PostedQtyKg` là của kế toán, bỏ qua. Dữ liệu vẫn được lưu nguyên như nạp |
| T5 | Lịch sử theo ngày chốt | **Chỉ bản mới nhất** (BR-42) |

## 3. Quy tắc nghiệp vụ

| Mã | Quy tắc | Nguồn | Trạng thái |
|---|---|---|---|
| BR-42 | Danh sách và chi tiết hiển thị bản mới nhất của mỗi cặp (TO, nguyên liệu) theo BR-19a. Không có lịch sử theo ngày chốt | BR-19a; T5 | CONFIRMED (24/10/2026) |
| BR-43 | Trạng thái hiển thị: **Chưa xuất** (Created), **Đang đi đường** (Shipped và chưa có ngày nhận, hoặc ngày nhận sau ngày chốt mới nhất), **Đã nhận** (Received). Lọc "đang đi đường" dùng đúng công thức BR-20 tại ngày chốt mới nhất | BR-20 | CONFIRMED (24/10/2026) |
| BR-44 | Tuổi đi đường (ngày) = ngày chốt mới nhất − `ShippedDate`. Tuổi ≥ N ngày (N = 7) thì gắn cờ "đi đường lâu". Chỉ hiển thị, không đổi mức cảnh báo và không đổi BR-20 | T3 | CONFIRMED (24/10/2026), N trong `cfg_System` |
| BR-45 | Phạm vi nhà máy: người có phạm vi `ASSIGNED` thấy TO khi kho đi **hoặc** kho đến nằm trong nhà máy được gán. Người có phạm vi `ALL` thấy tất cả. Vượt phạm vi khi xem chi tiết → 403; không có TO → 404 | Mục 3.4 của đặc tả; T2 | CONFIRMED (24/10/2026) |
| BR-46 | Màn hình chỉ đọc. Không có API ghi trên TO. TO chỉ đổi qua nạp file (BR-19a) | BR-19a | CONFIRMED (24/10/2026) |
| BR-47 | Chỉ dùng `ShippedQtyKg` và `ReceivedQtyKg`; không hao hụt; `PostedQtyKg` bỏ qua | T4 | **CONFIRMED** (25/10/2026), nội dung ở `business-rules.md` |

Kiểm tra dữ liệu khi đọc (không đổi dữ liệu): nếu một dòng không hợp lệ với CHECK của schema (ví dụ `ReceivedDate` trống khi đã `Received`) thì không xảy ra, vì CSDL đã chặn. Plan không thêm kiểm tra lại ở tầng đọc.

## 4. User Story và AC

Mỗi story có ít nhất một happy path và một error path (khung Bước 3 của tài liệu 6 bước).

**US-TO-01 — Xem danh sách TO.** As a PLANNER, I want to see all transfer orders with their status, so that I know which stock is moving between factories.
- AC-TO-01.01 (happy): Given NL đã nạp TO (bộ 36 ngày mẫu), When mở `/transfers` với tài khoản ADMIN, Then thấy đúng một dòng cho mỗi cặp (TO, nguyên liệu) của bản mới nhất, có số TO, kho đi, kho đến, trạng thái, ngày xuất, ngày nhận, kg xuất, kg đã nhập.
- AC-TO-01.02 (happy, trạng thái): Given một TO `Shipped` chưa có ngày nhận, When xem danh sách, Then trạng thái hiển thị "Đang đi đường" (BR-43).
- AC-TO-01.03 (error, chưa nạp): Given chưa có lần nạp TO nào, When mở danh sách, Then hiển thị trạng thái trống "Chưa có dữ liệu điều chuyển. Hãy nạp bộ ngày chốt." và không gọi lỗi 500.
- AC-TO-01.04 (error, không đăng nhập): Given không có token, When gọi `GET /transfers`, Then 401, không trả dữ liệu.

**US-TO-02 — Lọc, tìm, sắp xếp, phân trang.** As a PLANNER, I want to filter and search transfers, so that I can find the ones I need quickly.
- AC-TO-02.01 (happy, lọc): Given danh sách có TO ở nhiều trạng thái, When lọc trạng thái = Shipped và kho đến = HG, Then mọi dòng trả về đều thỏa cả hai điều kiện; tổng số dòng khớp với đếm trực tiếp trên dữ liệu.
- AC-TO-02.02 (happy, tìm): Given một số TO cụ thể, When tìm theo số TO hoặc mã nguyên liệu, Then kết quả chứa đúng các dòng khớp (không phân biệt hoa thường với số TO).
- AC-TO-02.03 (happy, phân trang): Given 47 dòng, When chọn 20 dòng/trang, Then có 3 trang; chọn Tất cả thì trả đủ 47 dòng. Phân trang theo bộ chọn Tất cả / 50 / 20 / 10.
- AC-TO-02.04 (happy, sắp xếp): Given danh sách đang xem, When sắp theo ngày xuất giảm dần, Then thứ tự đúng; NULL xếp cuối.
- AC-TO-02.05 (error, tham số sai): Given `pageSize=7` hoặc `sort` không thuộc danh sách cột cho phép, When gọi API, Then 400 với mã lỗi rõ ràng, không chạy truy vấn.

**US-TO-03 — Xem chi tiết một TO.** As a PLANNER, I want to open one transfer order, so that I can see all materials it carries and how long they have been on the road.
- AC-TO-03.01 (happy): Given TO 00094393 có 3 nguyên liệu, When mở `/transfers/00094393`, Then đầu trang hiện số TO, kho đi, kho đến; bảng hiện 3 dòng nguyên liệu với trạng thái, ngày, kg; có liên kết "Xem vị thế" cho từng dòng.
- AC-TO-03.02 (happy, cờ đi lâu): Given TO `Shipped` xuất 10 ngày trước ngày chốt, When xem chi tiết, Then dòng có cờ "đi đường lâu" (BR-44, N = 7).
- AC-TO-03.03 (error, không có TO): Given số TO không tồn tại, When mở chi tiết, Then 404 và màn hình báo "Không tìm thấy TO".
- AC-TO-03.04 (error, ngoài phạm vi): Given FACTORY có nhà máy HG được gán, And TO đi từ BD đến VL2 (không có HG), When gọi chi tiết, Then 403, không trả dòng nào.

**US-TO-04 — Phân quyền theo vai trò và nhà máy.** As an ADMIN, I want transfer data limited by role and factory, so that each user sees only what they manage.
- AC-TO-04.01 (happy): Given FACTORY có nhà máy HG, When gọi `GET /transfers`, Then chỉ nhận các dòng có kho đi hoặc kho đến là HG (BR-45).
- AC-TO-04.02 (error, thiếu quyền): Given vai trò không có `transfer.view`, When mở `/transfers`, Then menu không hiện mục; gọi API → 403.
- AC-TO-04.03 (error, không có quyền trên giao diện nhưng gọi API): Given người dùng thiếu `transfer.view`, When gọi trực tiếp API, Then 403 và không có truy vấn SQL nào được chạy.

## 5. I-P-O

| Use case | Input | Processing | Output |
|---|---|---|---|
| Danh sách | Lọc (trạng thái, kho đi, kho đến, nguyên liệu, Category, Nhóm, khoảng ngày xuất, chỉ đang đi đường), tìm (số TO, mã, tên NL), sắp xếp, trang, cỡ trang | Kiểm quyền và phạm vi ở server → SP `usp_Transfer_List` trả dữ liệu thô (kèm tổng số dòng) → Domain tính trạng thái BR-43 và tuổi BR-44 | Danh sách dòng và `meta` phân trang |
| Chi tiết | `transferNumber` | Kiểm phạm vi trên các dòng của TO → SP `usp_Transfer_GetByNumber` trả các dòng → Domain tính trạng thái, tuổi, cờ | Đầu trang (số TO, kho, trạng thái tổng hợp) và danh sách dòng nguyên liệu |

Trạng thái tổng hợp của một TO (đầu trang chi tiết): nếu có dòng đang đi đường thì "Đang đi đường"; nếu tất cả dòng đã nhận thì "Đã nhận"; nếu tất cả dòng chưa xuất thì "Chưa xuất"; còn lại "Một phần" (hiển thị số dòng từng trạng thái). Quy tắc này là hiển thị, không đổi dữ liệu. Đề xuất ghi thành BR-48 khi chủ dự án duyệt.

## 6. API, SP và tham số

**API**

| Method | Đường dẫn | Quyền | Ghi chú |
|---|---|---|---|
| GET | `/api/v1/transfers` | `transfer.view` | Query: `status`, `fromFactoryId`, `toFactoryId`, `materialId`, `category`, `materialGroup`, `shippedFrom`, `shippedTo`, `inTransitOnly`, `q`, `sort`, `page`, `pageSize` (Tất cả / 50 / 20 / 10) |
| GET | `/api/v1/transfers/:transferNumber` | `transfer.view` | Trả đầu trang và các dòng; 404 khi không có; 403 khi ngoài phạm vi |

Phản hồi theo gói `{ success, message, data, meta }` (chờ thầy duyệt Q-N04). Lỗi theo `{ success:false, error }`. Swagger mô tả cả hai endpoint.

**SP** (theo `usp_<Module>_<HànhĐộng>`, chỉ trả dữ liệu thô, có TRY/CATCH):
- `usp_Transfer_List`: nhận các tham số lọc, tìm, sắp xếp (danh sách cột cố định, không nối chuỗi), trang. Trả tập dữ liệu và tổng số dòng. Dùng `STRING_AGG` nếu cần (đã có từ SQL 2017). Không tính trạng thái.
- `usp_Transfer_GetByNumber`: nhận `TransferNumber`, trả các dòng. Không tính trạng thái.

Kiểu tham số: `IdList` (TVP, đã có) cho danh sách nhà máy nếu có phạm vi nhiều nhà máy. Không tạo kiểu mới trừ khi cần.

**Cấu hình mới:** `cfg_System.TransitAlertDays` (mặc định 7, khoảng 1–365). Thay đổi này là thay đổi schema: baseline `PremixTrack_V3_Schema.sql`, ERD, `baseline.json` và migration `database/migrations/001_cfg_system_transit_alert_days.sql` (cho DB đã tạo). Hai SP trả cột này cùng với dữ liệu, nên không cần đường đọc cấu hình riêng.

**Quyền mới:** `transfer.view` thêm vào danh mục quyền ở server, seed `02_sys_Role.sql`, đáp án `server/tests/fixtures/seedRoles.ts`, và migration `002_transfer_view_permission.sql` cho DB đã tạo. Quyền là dữ liệu khởi tạo, chủ dự án duyệt.

## 7. Kiến trúc và file (theo khung 3 lớp)

| Lớp | File dự kiến | Việc |
|---|---|---|
| Domain (`modules/transfer/domain/`) | `transferStatus.ts` | Hàm thuần: trạng thái BR-43, trạng thái tổng hợp, tuổi và cờ BR-44 |
| Service (`modules/transfer/services/`) | `list-transfers.service.ts`, `get-transfer-detail.service.ts` | Mỗi use case một service (DEC-18); kiểm phạm vi |
| Repository (`modules/transfer/repositories/`) | `sql-transfer.repository.ts`, `ports.ts` | Gọi hai SP qua `ProcedureService` |
| Controller và DTO | `transfer.controller.ts`, `dto/` | Validate query, phân trang, Swagger |
| Client | `client/src/transfers/` (V3 chưa có thư mục `features/`, theo cấu trúc `catalog/`, `imports/`) | `TransferListPage.tsx`, `TransferDetailPage.tsx`, `transferApi.ts`; route `/transfers` và `/transfers/:transferNumber`; menu theo `transfer.view` |

Không sửa `import/` và không sửa schema bảng `fact_Internal_Transfer`.

## 8. Kiểm thử và tiêu chí hoàn thành

- **Unit (domain):** `transferStatus.test.ts` với đáp án tính tay: Created, Shipped chưa nhận, Shipped đã nhận sau ngày chốt, Received; tuổi đúng 6, 7, 8 ngày; NULL ngày xuất; tổng hợp "Một phần".
- **E2E (repository giả):** `transfer.e2e.test.ts`: 401, 403 thiếu quyền, 403 ngoài phạm vi, 404, 400 tham số sai, lọc và phân trang.
- **Test DB (`npm run test:db`, trong transaction rồi hoàn tác):** `transfer.db.test.ts` chạy hai SP trên dữ liệu chèn trong sandbox; kiểm lọc, tổng số dòng, sắp xếp NULL cuối, và login ứng dụng không đọc được bảng trực tiếp.
- **Chốt chặn G1–G10:** G1 (quét tiếng Việt trong SP), G2 (không đổi schema ngoài `cfg_System` theo migration), G3 (SP không tính công thức), G4 (domain có test đáp án), G5 (mặc định từ chối, phạm vi NM), G6 (không thêm chức năng ngoài mục 1), G7 (chỉ THROW 504xx), G8 (test ghi chạy trong sandbox), G9 (ngày chốt từ `AppClock`), G10 (không dùng hàm chỉ có ở SQL 2022).
- **Giao diện:** kiểm tay bằng ADMIN, PLANNER, FACTORY (HG) và VIEWER trên dữ liệu bộ mẫu; 375px không cuộn ngang; sáng và tối.
- **Hoàn thành khi:** tất cả AC trên đạt có bằng chứng; `npm test`, `npm run test:db`, `npm run lint`, `npm run build` đều chạy; `tien-do.md` và `docs/domain/business-rules.md` (mã BR-42 trở đi) được cập nhật; quyền mới có trong seed và đáp án test.

## 9. Việc cần chủ dự án duyệt hoặc quyết định trước khi code

1. **Duyệt plan** này và thứ tự (đánh số bước hay đặt sau bước 5).
2. ~~Điểm T4 (`ScrappedQtyKg`)~~: đã chốt 25/10/2026 (BR-47): không hao hụt, không hiển thị.
3. **Bảng quyền VIEWER:** đề xuất cho VIEWER `transfer.view` (xem tất cả). Bảng quyền FE cập nhật 23/10 bỏ `position.view` của VIEWER. Cần chốt để hai hệ thống nhất quán, hoặc ghi rõ khác biệt.
4. **Thay đổi DB:** thêm `TransitAlertDays` vào `cfg_System` và mã quyền `transfer.view` vào seed. Mỗi lệnh ghi lên `PremixTrackDB`/`PremixTrack_V3` do chủ dự án duyệt riêng (CLAUDE.md: không chạy lệnh ghi khi chưa duyệt từng lệnh). Plan này không chạy lệnh nào.
5. **Phân trang:** `skill.md` ghi Tất cả / 50 / 20 / 10. FE hiện dùng 20 / 50 / Tất cả. Plan theo `skill.md`; xác nhận nếu muốn giữ FE.
6. **Nhánh và PR:** theo `.agent/rules.md`, làm trên nhánh con từ `dev`, một PR vào `dev`, không push khi chưa được duyệt.

## 10. Rủi ro

- **Dữ liệu chỉ có bản mới nhất (BR-42):** không so sánh được TO giữa hai ngày chốt. Nếu hội đồng hỏi lịch sử, câu trả lời là thiết kế có chủ ý.
- **Trạng thái theo ngày chốt:** BR-43 dùng ngày chốt mới nhất. Khi nạp bù (BR-38), trạng thái hiển thị không đổi, vì bản mới nhất vẫn là bản đã nạp sau cùng theo BR-19a. Cần test riêng.
- **Hiệu năng:** lọc và sắp xếp danh sách lớn. Số dòng TO thực tế trên bộ mẫu chưa được đo; mỗi file TO mẫu có 47 dòng. Index `IX_TO_To` và `IX_TO_From` đã có trong schema. Cần đo `usp_Transfer_List` khi có dữ liệu đủ bộ 36 ngày.

## 11. Kết quả triển khai (24/10/2026, nhánh `feat/to-tra-cuu`)

| Hạng mục | Trạng thái |
|---|---|
| SP `usp_Transfer_List`, `usp_Transfer_GetByNumber` | Đã viết; **chưa chạy trên SQL Server** (cần duyệt lệnh ghi/chạy SP) |
| Migration 001 (cột TransitAlertDays), 002 (quyền transfer.view) | Đã viết; chưa chạy trên DB |
| Schema baseline, ERD, `baseline.json`, seed 02 | Đã cập nhật (24 bảng, 225 cột, 65 CHECK) |
| Domain `transferStatus.ts` (BR-43, BR-44) | Xong, có test đáp án tính tay (`transferStatus.test.ts`) |
| Module `transfer`: repository, 2 service, controller, DTO, Swagger | Xong |
| Quyền `transfer.view` (danh mục, seed, đáp án test) | Xong; ADMIN 28, PLANNER 17, FACTORY 8, VIEWER 6 quyền |
| Test unit + e2e (repository giả) | Xong: 858 test qua; 1 test lỗi có sẵn do file `docs/operations/local-development.md` đang sửa dở có giá trị giống mật khẩu (xem mục 12) |
| Test tĩnh SP (`transferSql.test.ts`) | Xong |
| Test DB (`tests/db/transfer.db.test.ts`) | Đã viết; **NOT_RUN** (cần DB và duyệt) |
| Giao diện: danh sách, chi tiết, route, menu | Xong; `npm run build` và typecheck client qua; **chưa kiểm trên trình duyệt** (cần dữ liệu thật) |
| Liên kết "Xem vị thế" trên chi tiết (plan US-TO-03) | **Chưa làm**: V3 chưa có màn hình Vị thế |

## 12. Việc còn lại trước khi nộp nhánh

1. Chủ dự án duyệt chạy migration 001, 002 và hai SP trên `PremixTrack_V3` (lệnh do chủ dự án chạy hoặc duyệt từng lệnh).
2. Chạy `npm run test:db` và dán kết quả vào mô tả PR (mục "SP thay đổi").
3. Kiểm trên trình duyệt với ADMIN, PLANNER, FACTORY, VIEWER trên dữ liệu bộ mẫu.
4. Xử lý `docs/operations/local-development.md`: bản đang sửa dở (chưa commit) có dòng `DB_PASSWORD=` kèm giá trị. Test `noSecretsInRepo` báo lỗi vì dòng này. Không commit file này khi còn giá trị đó.
5. ~~Chủ dự án chốt T4~~: đã chốt 25/10/2026. Q-015 (BR-20a) đã chốt: BR-20a sửa theo `ReceivedQtyKg`.
