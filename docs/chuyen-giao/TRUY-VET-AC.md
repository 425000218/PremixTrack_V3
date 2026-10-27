# Bảng truy vết AC → BR → test (WP3, 26/10/2026)

**Đã duyệt ngày 26/10/2026 (chủ dự án).**

Đi kèm `USER-STORIES.md` 1.1 (26 story, 95 AC). File này **không chép nội dung quy tắc**: cột "BR / nguồn" chỉ dẫn mã tới `docs/domain/business-rules.md` hoặc mục đặc tả; mô tả AC nằm ở `USER-STORIES.md`.

Cách đọc cột "Test hiện có" (đường dẫn tính từ `server/tests/`):
- **Test thật**: có ca test chạy được cho đúng AC; ghi file và vị trí.
- **Domain**: chỉ có test hàm thuần (đáp án tính tay); chưa có API, SP, giao diện nên AC chưa kiểm được đầu cuối.
- **—**: module chưa code. Cột cuối nêu loại test phải có khi code. Từ module mới (D4, Q-021), **tên ca test chứa mã AC** (ví dụ `AC-LOC-02.3: …`); module đã code giữ tên cũ, chỉ ghi vào bảng này.

Ghi chú nguồn: các mã `AC-0x.xx`, `AC-T..`, `AC-TO-..`, `AC-03a.xx`, `AC-01b.xx` là mã cũ nằm trong tên test (đặc tả, plan TASK-B0x, plan TASK-TO); ánh xạ sang mã mới nằm ở dòng "Nguồn" của từng story trong `USER-STORIES.md`.

## 1. Story đã code (`ĐÃ CÓ`)

| AC | BR / nguồn | Test hiện có | Ghi chú |
|---|---|---|---|
| ALL-01.1 | đặc tả 5.1, 6.2 | Test thật: `e2e/auth.e2e.test.ts` "POST /auth/login, GET /auth/me (AC-01.01)" | |
| ALL-01.2 | đặc tả 5.1 | Test thật: `e2e/auth.e2e.test.ts` "sai mật khẩu, tên không tồn tại, tài khoản khóa → cùng 401" | |
| ALL-01.3 | đặc tả 5.1 (5 lần / 15 phút / IP) | Test thật: `e2e/auth.e2e.test.ts` "Rate limit đăng nhập"; Domain: `unit/loginThrottle.test.ts` | |
| ALL-01.4 | đặc tả 5.1, 3.3 (A6) | Test thật: cùng ca "tài khoản khóa" ở ALL-01.2; `e2e/auth.e2e.test.ts` "A6: khóa tài khoản…" | |
| ALL-02.1 | đặc tả 5.1 | Test thật: `e2e/auth.e2e.test.ts` "đúng → 200 + token mới…" | |
| ALL-02.2 | đặc tả 5.1 | Test thật: `e2e/auth.e2e.test.ts` "mật khẩu hiện tại sai → 400…" | |
| ALL-02.3 | đặc tả 5.1 | Test thật: `e2e/auth.e2e.test.ts` "đăng xuất → token đó gọi API bị 401" (AC-01.07) | |
| ADM-01.1 | đặc tả 5.1, 3.4 | Test thật: `e2e/users.e2e.test.ts` "201 → tài khoản mới đăng nhập được…" | |
| ADM-01.2 | đặc tả 5.1 (AC-01.05) | Test thật: `e2e/users.e2e.test.ts` "AC-01.05: FACTORY không có nhà máy → 400" | |
| ADM-01.3 | đặc tả 3.3 (A7) | Test thật: `e2e/users.e2e.test.ts` "A7: USER_ADMIN tạo tài khoản vai trò ADMIN → 403" | |
| ADM-01.4 | đặc tả 5.1, `.skill/skill.md` mục 8 | Test thật: `e2e/users.e2e.test.ts` "GET /users (AC-01b.L1, L2)" | |
| ADM-02.1 | đặc tả 3.3 (A6) | Test thật: `e2e/users.e2e.test.ts` "A6: khóa tài khoản đang đăng nhập → request kế tiếp 401" | |
| ADM-02.2 | đặc tả 3.4 | Test thật: `e2e/users.e2e.test.ts` "tự khóa / tự đổi vai trò → 403" | |
| ADM-02.3 | đặc tả 3.3 (D3) | Test thật: `e2e/users.e2e.test.ts` "đã có dữ liệu → 409…"; `db/users.db.test.ts` | |
| SUP-01.1 | BR-31, đặc tả 5.3 | Test thật: `e2e/master-data-import.e2e.test.ts` AC-03a.02; `db/import.db.test.ts` AC-03a.02 | |
| SUP-01.2 | BR-31, đặc tả 5.3 | Test thật: `e2e/master-data-import.e2e.test.ts` AC-03a.06, AC-03a.07; `unit/masterDataParser.test.ts` | |
| SUP-01.3 | BR-31 (idempotent) | Test thật: `db/import.db.test.ts` AC-03a.03 (AC-03.01) | |
| SUP-03.1 | BR-14, BR-15b | Test thật: `unit/importForecastHistoryServices.test.ts` "AC-SUP-03.1: …" (3 ca); `e2e/daily-set-import.e2e.test.ts` "AC-SUP-03.1: …" (2 ca); Domain: `unit/forecastDomain.test.ts`; `db/importDailySet.db.test.ts` AC-SUP-03.1 (PASS 26/10/2026) | Một file = một version; nạp lại thay |
| SUP-03.2 | BR-21, BR-22a | Test thật: `unit/importForecastHistoryServices.test.ts` "AC-SUP-03.2: …" (3 ca); `e2e/daily-set-import.e2e.test.ts` "AC-SUP-03.2: …" | |
| SUP-04.1 | BR-15, BR-15d, BR-17; đặc tả 8.3 | Test thật: `unit/importDailySetServices.test.ts` "AC-SUP-04.1: …" (4 ca) + "AC-03.08", "BR-15d", "BR-21a"; `e2e/daily-set-import.e2e.test.ts` "AC-SUP-04.1: …"; Domain: `unit/qualityChecksDomain.test.ts`, `unit/dailySetDomain.test.ts`, `unit/poReceiptDomain.test.ts`, `unit/transferImportDomain.test.ts`; `db/importDailySet.db.test.ts` AC-SUP-04.1 (PASS 26/10/2026) | Kiểm chéo ghi `WARNING` (Q-004 phương án a) |
| SUP-04.2 | BR-17, BR-22 | Test thật: `unit/importDailySetServices.test.ts` "AC-SUP-04.2: …" (4 ca); `e2e/daily-set-import.e2e.test.ts` "AC-SUP-04.2: …" | Xem trước trả 200 + `canCommit=false` + `setErrors` (như xem trước Master); ghi trả 400 |
| SUP-04.3 | BR-38, BR-15e | Test thật: `unit/importDailySetServices.test.ts` "AC-SUP-04.3: …" (3 ca); `e2e/daily-set-import.e2e.test.ts` "AC-SUP-04.3: …" (409 → 201); Domain: `unit/importChangesAndIssues.test.ts` | |
| SUP-04.4 | BR-15 (xóa rồi chèn) | Test thật: `unit/importDailySetServices.test.ts` "AC-SUP-04.4: …"; `db/importDailySet.db.test.ts` AC-SUP-04.4 (PASS 26/10/2026) | Hành vi "không nhân đôi" do SP: chỉ `db/` chứng minh |
| SUP-08.1 | đặc tả 5.3 | Test thật: `unit/importForecastHistoryServices.test.ts` "AC-SUP-08.1: …" (2 ca); `e2e/daily-set-import.e2e.test.ts` "AC-SUP-08.1: …" (2 ca); `db/importDailySet.db.test.ts` AC-SUP-08.1 (PASS 26/10/2026) | |
| SUP-08.2 | đặc tả 5.3 | Test thật: `unit/importForecastHistoryServices.test.ts` "AC-SUP-08.2: …" (2 ca); `e2e/daily-set-import.e2e.test.ts` "AC-SUP-08.2: …" (2 ca) | |
| SUP-08.3 | đặc tả 3.3 (`import.view`) | Test thật: `e2e/daily-set-import.e2e.test.ts` "AC-SUP-08.3 và quyền: …" | |
| LOC-04.1 | BR-45, BR-46 | Test thật: `e2e/transfer.e2e.test.ts` AC-TO-01.01, AC-TO-04.01 | |
| LOC-04.2 | BR-45 (phạm vi nhà máy) | Test thật: `e2e/transfer.e2e.test.ts` AC-TO-03.04 | |
| LOC-04.3 | BR-44 | Test thật: `e2e/transfer.e2e.test.ts` AC-TO-01.02; Domain: `unit/transferStatus.test.ts` | |
| LOC-04.4 | BR-47 | Test thật: `unit/transferSql.test.ts` "không lộ ScrappedQtyKg, PostedQtyKg (BR-47)" (kiểm trên file SQL của SP; giao diện chưa có test riêng) | |
| POS-02.1 | BR-48, BR-10 | Test thật: `e2e/dataFreshness.e2e.test.ts` "ngày chốt rất cũ → isStale"; Domain: `unit/dataFreshness.test.ts`; `db/dataFreshness.db.test.ts` | Thanh hiện ở Trang chủ và bảng Vị thế, chi tiết cặp (bước 6); Bảng điều khiển chưa có |
| POS-02.2 | BR-48 | Test thật: `e2e/dataFreshness.e2e.test.ts` "tương lai xa", "chưa nạp lần nào"; `unit/dataFreshness.test.ts` (biên bằng N) | |
| POS-01.1 | BR-03 → BR-16a, đặc tả 5.4 | Test thật: `unit/positionServices.test.ts` AC-POS-01.1 (10 cặp khớp đáp án tính tay 0,01 kg / 0,1 ngày); `e2e/position.e2e.test.ts` AC-POS-01.1 (401, 403, mức và DOI qua HTTP); Domain: `unit/positionExpected.test.ts`, `unit/positionDomain.test.ts`; hợp đồng SQL: `unit/positionSqlContract.test.ts`; `db/position.db.test.ts` (**NOT_RUN**: chờ chủ dự án chạy SP) | 72 dòng: thân SP chạy chỉ đọc trên dữ liệu demo ngày 23/10/2026 cho đúng 72 cặp (30 Nguy cấp, 18 Cảnh báo, 18 Cân đối, 6 Không nhu cầu); giao diện 4 vai trò kiểm bằng Playwright MCP (`docs/playwright-mcp/kq-vithe-*.png`) |
| POS-01.2 | BR-34 → BR-36a, `.skill/skill.md` mục 8 | Test thật: `unit/positionServices.test.ts` AC-POS-01.2 (lọc mức, nhà máy, Category, Nhóm, cờ; tìm; sắp xếp, rỗng xếp cuối; phân trang); `e2e/position.e2e.test.ts` AC-POS-01.2 (lọc, sắp xếp, phân trang, 7 tham số sai → 400) | Lọc, sắp xếp, cắt trang làm sau khi tính (đặc tả E.2) |
| POS-01.3 | BR-19c, BR-20, BR-04, BR-16 | Test thật: `unit/positionServices.test.ts` AC-POS-01.3 (PO FIFO có tuổi, dòng trễ hạn, phiếu nhận sau C, TO, khóa); `e2e/position.e2e.test.ts` AC-POS-01.3; Domain: `unit/poAge.test.ts` | Dự phóng 28 ngày (bước 13, PASS 27/10/2026): `e2e/position.e2e.test.ts` (28 ngày liên tiếp, NO_DEMAND → null), `unit/pairProjection.test.ts`, Domain `unit/projectStock.test.ts`; giao diện Playwright MCP `kq-duphong-chitiet-planner.png` (DB thật) |
| POS-01.4 | BR-35 (phạm vi), G5 | Test thật: `unit/positionServices.test.ts` AC-POS-01.4 (kể cả ASSIGNED chưa gán nhà máy); `e2e/position.e2e.test.ts` AC-POS-01.4 (danh sách, chi tiết → 403) | |
| POS-01.5 | đặc tả 5.4, FEATURE-04 | Test thật: `unit/positionServices.test.ts` AC-POS-01.5 (404 "chưa nạp"); giao diện: Playwright MCP `kq-vithe-trong.png` (PLANNER thấy liên kết sang Nạp dữ liệu) | Trạng thái trống ở giao diện chưa có test tự động |
| VIE-02.1 | BR-35 | Test thật: `e2e/position.e2e.test.ts` AC-VIE-02.1 (VIEWER thấy mọi nhà máy, lọc, sắp xếp, phân trang) | |
| VIE-02.2 | quyền chỉ đọc | Test thật: `e2e/position.e2e.test.ts` AC-VIE-02.2 (VIEWER không có các mã ghi); `e2e/demandOverride.e2e.test.ts` AC-VIE-02.2 (VIEWER `POST /demand-overrides` → 403, không có dòng mới); giao diện Playwright MCP `kq-suatay-viewer.png` (không có nút sửa) | API ghi khóa, kế hoạch giao: 403 kiểm ở `blocks.e2e` (bước 8) và bước 10 |
| VIE-03.1 (phần khóa) | `block.view` | Test thật: `e2e/blocks.e2e.test.ts` AC-VIE-03.1 (VIEWER thấy mọi nhà máy, trạng thái suy ra từ EndDate, chỉ đọc) | |
| VIE-03.2 (phần khóa) | `block.create`, `block.release` | Test thật: `e2e/blocks.e2e.test.ts` AC-VIE-03.2 (VIEWER khóa, mở khóa → 403, không tạo lệnh) | |
| VIE-01.1 | BR-10, BR-48, đặc tả 5.5 (AC-05.01) | Test thật: `unit/dashboardDomain.test.ts` AC-VIE-01.1 (đếm theo 5 mức, ma trận NL × NM, NL mức nặng nhất lên trước, mỗi ô giữ mức và DOI của dòng vị thế); `unit/dashboardService.test.ts` AC-VIE-01.1 (chưa nạp → `hasData = false`, 404 khi chỉ định ngày chưa nạp); `e2e/dashboard.e2e.test.ts` AC-VIE-01.1 (401, 403 thiếu `dashboard.view`, 4 vai trò 200; số theo mức khớp đáp án tính tay 4/1/2/2/1; mức và DOI mỗi ô khớp `GET /position`) | Giao diện: Playwright MCP `kq-dashboard-admin/planner/factory/viewer/375px.png` PASS (`docs/tien-do.md` mục 3o). Trạng thái trống ở giao diện chưa chạy |
| VIE-01.2 | BR-04, Q-017, đặc tả 5.5 | Test thật: `unit/dashboardDomain.test.ts` AC-VIE-01.2 (cờ dữ liệu không đếm cờ thông tin `DEMAND_OVERRIDE`; tồn bị khóa = số cặp + tổng kg, không có tỷ lệ); `unit/dashboardService.test.ts` AC-VIE-01.2 (khóa 100 + 250,5 = 350,5 kg trên 2 cặp); `e2e/dashboard.e2e.test.ts` AC-VIE-01.2 (cờ, tồn bị khóa, 6 loại file ở "lần nạp gần nhất") | **Bấm ô mức / ô cặp → bảng vị thế đã lọc**: chỉ ở giao diện (liên kết `/position?level=…&factoryId=…&category=…&materialGroup=…&snapshotDate=…`, ô cặp → `/position/detail`); Playwright MCP PASS (`kq-dashboard-sang-vithe.png`: Premix + Cảnh báo 14 = 14 dòng Vị thế; ô cặp → chi tiết); chưa có test tự động |
| VIE-01.3 | đặc tả 5.5 (AC-05.03) | Test thật: `unit/dashboardDomain.test.ts` AC-VIE-01.3 (tổng các mức = số cặp); `unit/dashboardService.test.ts` AC-VIE-01.3 (lọc Category + Nhóm); `e2e/dashboard.e2e.test.ts` AC-VIE-01.3 (7 bộ lọc: tổng các ô mức = `meta.totalItems` của `GET /position` cùng bộ lọc; số ô ma trận bằng nhau) | Dùng chung `LoadPositionRowsService` với bảng vị thế nên hai màn hình không tính hai lần (G3) |
| VIE-01.4 | G5, đặc tả 5.5 (AC-05.04) | Test thật: `e2e/dashboard.e2e.test.ts` AC-VIE-01.4 (FACTORY chỉ thấy cột nhà máy mình; nhà máy khác → 403 không có dữ liệu; PLANNER, VIEWER thấy 5 cột; POST, PUT, PATCH, DELETE vào `/dashboard/summary` → 404 vì không có route ghi); `unit/permissionMatrix.test.ts` (VIEWER không có quyền ghi nào) | **API ghi trả 403: NOT_RUN** vì module Bảng điều khiển không có route ghi (trả 404, không phải 403); 403 của VIEWER trên các route ghi thật kiểm ở từng module ghi (users, import…) |
| ADM-05.1 | BR-12, BR-53 | Test thật: `e2e/config.e2e.test.ts` AC-ADM-05.1 (lưu hợp lệ → người sửa, thời điểm, nhật ký chỉ tham số đổi; PLANNER, FACTORY, VIEWER → 403); Domain: `unit/masterDataConfigDomain.test.ts` (7 < 15 < 75 ≤ 90; đổi Warning thì `resolveThresholds` đổi theo); `unit/configSqlContract.test.ts`; `db/config.db.test.ts` (cần chạy `test:db`) | Giao diện kiểm bằng Playwright 26/10/2026 trên API tạm (mục 3q của `docs/tien-do.md`): đổi Warning → bảng Vị thế đổi theo |
| ADM-05.2 | BR-12 | Test thật: `e2e/config.e2e.test.ts` AC-ADM-05.2 (Warning = Critical, Overstock ≤ Warning, Overstock NL dùng ít < Overstock, thiếu hoặc thừa trường → 400, không đổi); Domain: `unit/masterDataConfigDomain.test.ts` | CHECK `CK_cfg_Order` là lớp an toàn: `db/config.db.test.ts` (547) |
| ADM-05.3 | BR-12b | Test thật: `e2e/config.e2e.test.ts` AC-ADM-05.3 (hai cặp sai thứ tự → 409 kèm danh sách cặp, không lưu; sửa ghi đè rồi lưu được); Domain `findThresholdConflicts` (`unit/masterDataConfigDomain.test.ts`); `unit/configSqlContract.test.ts` (đọc mọi ngưỡng và kiểm trong cùng transaction khóa `cfg_System`) | Trả 409 theo Gói module M02 (FE trả 400) |
| ADM-05.4 | BR-48, BR-44, BR-49 → BR-51 | Test thật: `e2e/config.e2e.test.ts` AC-ADM-05.4 (đổi StaleDataDays, TransitAlertDays, 3 tham số BR-49 → BR-51 → đọc lại thấy ngay); Domain `unit/masterDataConfigDomain.test.ts` (mặc định 60, 20, 30 khớp schema); `db/config.db.test.ts` | Màn hình BR-48, BR-44 đọc `cfg_System` mỗi lần |
| ADM-05.5 | BR-31 | Test thật: `e2e/config.e2e.test.ts` AC-ADM-05.5 (PIC, số lẻ, lead time; ADMIN sửa được, PLANNER, FACTORY, VIEWER → 403); AC-02.01 (mã, tên, Category, Nhóm → 400) ở `e2e/catalog.e2e.test.ts`; `unit/configSqlContract.test.ts` (nạp lại Master không ghi PIC, số lẻ, lead time); `db/config.db.test.ts` | |
| SUP-06.1 | BR-26, BR-26c, BR-33 | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-SUP-06.1 (PLANNER lưu nhiều nhà máy một lần, tấn → kg, GET trả lại đúng tấn và đúng `lastUpdatedAt`); Domain `unit/deliveryPlanRules.test.ts`; `unit/deliveryPlanSqlContract.test.ts`; `db/deliveryPlan.db.test.ts` AC-SUP-06.1 (PASS 27/10/2026, 190/190) | Giao diện: Playwright MCP `kq-kehoach-planner-luu-canh-bao.png` (DB thật); đường dự phóng cập nhật sau lưu: `unit/pairProjection.test.ts` (bước 13) |
| SUP-06.2 | BR-26, BR-53 | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-SUP-06.2 (người tạo dòng = tài khoản lưu; nhật ký `delivery-plan.save` có người, hành động, tóm tắt `{"changedCells","oldTotalKg","newTotalKg"}`, Detail ≤ 1000 ký tự); `db/deliveryPlan.db.test.ts` AC-SUP-06.2 | Người sửa cuối ghi ở nhật ký, không thêm cột |
| SUP-06.3 | BR-26c (một transaction) | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-SUP-06.3 (PO không thuộc cặp, cặp chưa gán → 400, dòng hợp lệ trước đó cũng không được ghi); `unit/deliveryPlanSqlContract.test.ts` (mốc 409 và mọi kiểm dữ liệu đứng trước lệnh ghi đầu tiên); `db/deliveryPlan.db.test.ts` AC-SUP-06.3 | SP ném lỗi thì rollback cả transaction bao ngoài nên test:db kiểm bằng đếm dòng đã commit |
| LOC-01.1 | BR-26, BR-26c | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-LOC-01.1 (FACTORY lưu nhà máy được gán); `db/deliveryPlan.db.test.ts` AC-LOC-01.1; giao diện Playwright MCP | Đường dự phóng cập nhật (bước 13): `unit/pairProjection.test.ts` AC-LOC-01.1 (kế hoạch đã lưu cộng vào tồn tầng 1 đúng ngày); không kiểm trên giao diện DB thật để khỏi ghi DB (`NOT_RUN` phần giao diện) |
| LOC-01.2 | BR-35, G5 | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-LOC-01.2 (FACTORY gán HG lưu BD → 403, lưới lẫn HG + BD → 403 cả lưới, xem BD → 403, po-options BD → 403, không ghi gì); `db/deliveryPlan.db.test.ts` AC-LOC-01.2 (50403) | Giao diện: FACTORY chỉ thấy BD ở ô chọn nhà máy (`kq-kehoach-factory.png`) |
| LOC-01.3 | BR-26d | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-LOC-01.3 (PO còn 3 tấn, kế hoạch 3,5 → cảnh báo kèm số tấn, vẫn lưu; bằng 3 → không cảnh báo); Domain `overRemaining` (`unit/deliveryPlanRules.test.ts`); `db/deliveryPlan.db.test.ts` AC-LOC-01.3 | Giao diện: cảnh báo 20,5 > 20,207 tấn trên DB thật |
| LOC-01.4 | BR-26c, BR-26a | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-LOC-01.4 (≤ 0, quá 3 số lẻ, không phải số → 400 theo ô `lines[i].planned[d]`; trùng PO cùng ngày → 409; dòng không PO được trùng; không ghi gì); Domain AC-T28.02 | |
| LOC-01.5 | BR-26b | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-LOC-01.5 (20 tấn Thứ 2, nhận 15 tấn Thứ 3 → đã nhận ở Thứ 3, còn thiếu 20 và −15, tổng 5); Domain `reconcile` (AC-07.02, AC-T28.03 → .05); `db/deliveryPlan.db.test.ts` AC-LOC-01.5 | |
| VIE-03.1 (phần kế hoạch giao) | `delivery-plan.view` | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-VIE-03.1 (VIEWER, ADMIN xem lưới mọi nhà máy và po-options); giao diện Playwright MCP `kq-kehoach-viewer.png`, `kq-kehoach-admin.png` (không có nút ghi) | |
| VIE-03.2 (phần kế hoạch giao) | `delivery-plan.edit` | Test thật: `e2e/delivery-plan.e2e.test.ts` AC-VIE-03.2 (VIEWER, ADMIN `PUT` → 403, không gọi SP, không ghi) | |
| Q-003 (b) chống ghi đè lưới | Q-003 (27/10/2026) | Test thật: `e2e/delivery-plan.e2e.test.ts` "chống ghi đè lưới" (người lưu sau nhận 409, không dòng nào đổi, tải lại rồi lưu được; mốc lọc NCC không lệch); `db/deliveryPlan.db.test.ts` (mốc lệch → 50409, không ghi) | Giới hạn: `UpdatedAt` 1 giây; xóa dòng không phải mới nhất không bị phát hiện |
| SUP-02.1 | BR-31 | Test thật: `e2e/config.e2e.test.ts` AC-SUP-02.1 (tắt cặp không còn PO → 200, bật lại; nhật ký old/new); `db/config.db.test.ts` (dữ liệu PO giữ nguyên); `unit/configSqlContract.test.ts` | Cặp ẩn khỏi vị thế: kiểm bằng Playwright 26/10/2026 (API tạm) |
| SUP-02.2 | BR-52 | Test thật: `e2e/config.e2e.test.ts` AC-SUP-02.2 (còn PO 20.825 kg thiếu `confirmDeactivate` → 409, không ghi, không nhật ký; kèm `true` → 200, nhật ký ghi xác nhận); `unit/configSqlContract.test.ts`; `db/config.db.test.ts` (650 kg = 400 + 250, PO bản cũ không tính) | Giao diện hộp xác nhận hai bước kiểm bằng Playwright |
| SUP-02.3 | BR-31 | Test thật: `e2e/config.e2e.test.ts` AC-SUP-02.3 (FACTORY, VIEWER, ADMIN → 403, không ghi; 401; PLANNER phạm vi ASSIGNED ngoài nhà máy → 403, G5) | |
| SUP-09.1 | BR-12, BR-12a | Test thật: `e2e/config.e2e.test.ts` AC-SUP-09.1 (ghi đè Overstock 60, thêm / sửa / xóa → 204, về mặc định); Domain `resolveThresholds` (60 so với 75); `db/config.db.test.ts` (`usp_Position_LoadSnapshot` thấy 60, xóa → `HasThreshold = 0`) | |
| SUP-09.2 | BR-12a, BR-35, BR-36a | Test thật: `e2e/config.e2e.test.ts` AC-SUP-09.2 (15 ca 400, biên hợp lệ, 403, 404); Domain `checkThresholdOverride` (`unit/masterDataConfigDomain.test.ts`); `db/config.db.test.ts` (CHECK 547) | |
| SUP-09.3 | BR-12c | Test thật: `e2e/config.e2e.test.ts` AC-SUP-09.3 (1.000 kg > nhu cầu tháng 633 kg Forecast → 200 vẫn lưu kèm cảnh báo; bằng hoặc nhỏ hơn, không có Forecast → không cảnh báo); Domain `warnDeliveryQtyOverDemand` | Chưa kiểm nguồn "số sửa tay" qua API (F04b bước 12); domain có ca |

## 2. Story chưa code: một số AC đã có test domain (dòng "—" là chưa có test nào)

| AC | BR / nguồn | Test hiện có | Test phải có khi code |
|---|---|---|---|
| POS-02.3 | BR-19c | Domain: `unit/poAge.test.ts`; `e2e/demandOverride.e2e.test.ts` AC-POS-02.3 (cờ `PO_LATE_RECEIPT` trả kèm `poLateAge`); giao diện: chip "PO trễ hạn nhận (n tháng m ngày)" ở bảng vị thế, dòng PO tô đỏ ở chi tiết cặp (Playwright MCP `kq-suatay-bang-vithe-co.png`) | |
| POS-02.4 | BR-49, BR-50, BR-51 (mặc định 60, 20, 30%: `CONFIRMED`, Q-021 mục C) | Test thật: Domain `unit/stockFlags.test.ts` AC-POS-02.4 (đáp án tính tay, kể cả biên "chưa đủ dữ liệu Movement" của BR-49, bằng ngưỡng không gắn cờ); `unit/positionSqlContract.test.ts`; `e2e/demandOverride.e2e.test.ts` (lọc theo cờ, cặp nào mang cờ); `e2e/dashboard.e2e.test.ts` (cờ vào đếm cảnh báo); `db/demandOverride.db.test.ts` (SP trả tham số và ngày chốt Movement); tham số: `unit/masterDataConfigDomain.test.ts` AC-ADM-05.4 | `db/` chờ chủ dự án chạy SP |
| SUP-05.1 | BR-36, BR-36b (F04c, bước 13) | Test thật (PASS 27/10/2026): `e2e/delivery-plan-suggestions.e2e.test.ts` AC-SUP-05.1 (PLANNER 200; ADMIN, VIEWER 403; không token 401; tuần sai 400; cặp tồn 690 kg, d = 100 → giao 06/10, 0,7 tấn, trễ so với mốc; không giao Chủ nhật; chỉ đọc, bấm lại cùng kết quả; lịch đã lưu tính vào tầng 1); Domain `unit/suggestDeliveries.test.ts`, `unit/suggestDeliveriesExpected.test.ts`, `unit/pairProjection.test.ts` (lưới = dự phóng tầng 2) | Giao diện Playwright MCP `kq-dexuat-planner-*.png`, `kq-dexuat-viewer-khong-nut.png` (DB thật); `db/`: không SP mới |
| SUP-05.2 | BR-36a, BR-36c, đặc tả 5.9 (F04c, bước 13) | Test thật: `e2e/delivery-plan-suggestions.e2e.test.ts` AC-SUP-05.2 (không PO: thiếu nguồn từ 06/10, 0,61 tấn; PO nhỏ hơn một chuyến: giao 0,3 tấn rồi báo thiếu); Domain: `suggestDeliveries.test.ts` (năm ví dụ BR-36c) | Giao diện khung "thiếu nguồn" (34 cặp, DB thật); nút "Đưa vào danh sách cần mua" tắt chờ F08b (bước 15); phần "PO bổ sung sau", BR-36d: Q-025, để sau |
| SUP-05.3 | BR-36 (tuần đã qua) (F04c, bước 13) | Test thật: `e2e/delivery-plan-suggestions.e2e.test.ts` AC-SUP-05.3 (tuần đã qua theo ngày chốt và theo AppClock → `PAST_WEEK`; chưa có ngày chốt → `NO_SNAPSHOT`; không cặp nào); Domain `suggestDeliveries.test.ts` (biên) | Giao diện: thông báo "Tuần đã qua, không đề xuất" |
| SUP-07.1 | BR-25, BR-25a | Test thật: `e2e/purchase-request.e2e.test.ts` AC-SUP-07.1 / AC-08.01 (DOI 6,9 → 1.000 kg), AC-08.02 (14,9 → 800; 15 → 800; 15,1 → không có dòng), AC-08.03 (SENT 500 → giảm 500; MATCHED không trừ), BR-25a (trừ PO đang về); Domain `unit/suggestPurchaseQty.test.ts` | |
| SUP-07.2 | BR-27 (BR-27b gợi ý khớp PO hoãn) | Test thật: `e2e/purchase-request.e2e.test.ts` AC-SUP-07.2 (tạo nhiều dòng → mã PR261005-001..003, SENT; một dòng lỗi → 400 kèm lines[i].field, không ghi dòng nào), AC-08.04 (xlsx đọc lại đúng số dòng, kg, cột); `unit/purchaseRequestSqlContract.test.ts`; `db/purchaseRequest.db.test.ts` (mã liên tục, một dòng lỗi, nhật ký BR-53) | `db/purchaseRequest.db.test.ts` PASS 27/10/2026 (147/147); hai request cùng lúc thật chưa kiểm (G8), chỉ kiểm tĩnh khóa UPDLOCK, HOLDLOCK |
| SUP-07.3 | BR-27a | Test thật: `e2e/purchase-request.e2e.test.ts` AC-SUP-07.3 (MATCHED kèm số PO; EXPIRED, CANCELLED; nhật ký cũ/mới); Domain `unit/purchaseRequestRules.test.ts` (AC-08.05, AC-T29.04); `db/purchaseRequest.db.test.ts` | |
| SUP-07.4 | BR-27a | Test thật: `e2e/purchase-request.e2e.test.ts` AC-SUP-07.4 (MATCHED thiếu PO → 400; từ trạng thái cuối → 409; 404; 401; 403 cho ADMIN, FACTORY, VIEWER); `unit/purchaseRequestServices.test.ts` (G5); `db/purchaseRequest.db.test.ts` (50400, 50404, 50409) | |
| LOC-02.1 | BR-28 | Test thật: `e2e/blocks.e2e.test.ts` AC-LOC-02.1 (khóa 2.000 kg trên SOH 8.170 → khả dụng 6.170, DOI giảm, mức BALANCED → WARNING qua `/position`; nhật ký old/new BR-53); `unit/blockServices.test.ts`; `db/blocks.db.test.ts` (cần chạy `test:db`) | Giao diện đã kiểm bằng Playwright 26/10/2026 (mục 3p của `docs/tien-do.md`) |
| LOC-02.2 | BR-28 | Test thật: `e2e/blocks.e2e.test.ts` AC-LOC-02.2 (EndDate = ngày chốt: hết hiệu lực tại C, còn tại C−1; cùng ngày bắt đầu được; thiếu hoặc sai ngày → 400); domain `unit/blockRules.test.ts`; `db/blocks.db.test.ts` | |
| LOC-02.3 | BR-28a | Test thật: `e2e/blocks.e2e.test.ts` AC-LOC-02.3 (vượt SOH → 400 kèm 4231 kg, chưa có SOH → 400); `unit/blockServices.test.ts` (184,8 tấn − 66 − 33 → tối đa 85,8 tấn); `unit/blockSqlContract.test.ts`; `db/blocks.db.test.ts` (PASS) | **Hai lệnh khóa cạnh tranh thật (hai kết nối): NOT_RUN** (G8: test ghi chỉ trong transaction) |
| LOC-02.4 | BR-28 | Test thật: `e2e/blocks.e2e.test.ts` AC-LOC-02.4 (409 mở lần hai, 404); `db/blocks.db.test.ts` (50409, 50404) | |
| LOC-02.5 | BR-35, G5 | Test thật: `e2e/blocks.e2e.test.ts` AC-LOC-02.5 (FACTORY ngoài phạm vi → 403; ADMIN → 403; danh sách chỉ nhà máy gán); `db/blocks.db.test.ts` | |

## 3. Story chưa code, chưa có test

Mọi AC dưới đây ở trạng thái "—". Cột cuối là nguồn và loại test cần có.

| Story, AC | BR / nguồn | Test phải có khi code |
|---|---|---|
| ADM-03.1 → .4 (nhật ký) | đặc tả E.3 bước 14, G2a, mã `audit.view` (mã và ma trận xong ở 5a: `unit/permissionMatrix.test.ts` "AC-ADM-03.4", chỉ ADMIN) | API (đúng quyền, 403), `db/` (bảng chỉ thêm dòng), domain tóm tắt lưu kế hoạch |
| ADM-04.1 → .5 (phân quyền) | đặc tả 3.3 (A1 → A4); `GET /roles` đã có | API, `db/` (một transaction vai trò + quyền). A4 (AC-ADM-04.4 phần ADMIN bộ 20 quyền cố định) xong ở bước 5a: `unit/permissionMatrix.test.ts` "AC-ADM-04.4", `e2e/auth.e2e.test.ts` "AC-ADM-04.4", `unit/authInfrastructure.test.ts`; phần sửa/xóa ADMIN → 403 chờ F01c |
| SUP-10.1 → .3 (F08b, `PROPOSED`) | đặc tả 5.9 | Chỉ viết khi chủ dự án chốt; cắt đầu tiên nếu trễ |
| LOC-03.1 | BR-05a, BR-05b | Test thật: Domain `unit/demandOverrideDomain.test.ts` AC-LOC-03.1; `e2e/demandOverride.e2e.test.ts` AC-LOC-03.1 (sửa 10.000 kg → 201, DOI 90,4 → 5,7, mức Nguy cấp, cờ nhu cầu sửa tay); `db/demandOverride.db.test.ts`; giao diện Playwright MCP `kq-suatay-planner-sau-luu.png` | `db/` chờ chủ dự án chạy SP |
| LOC-03.2 | BR-05a | Test thật: `unit/demandOverrideDomain.test.ts`; `e2e/demandOverride.e2e.test.ts` AC-LOC-03.2 (kg âm → 400, không ghi); `db/demandOverride.db.test.ts` (50400) | `db/` chờ chủ dự án chạy SP |
| LOC-03.3 | BR-05a | Test thật: `unit/demandOverrideDomain.test.ts`; `e2e/demandOverride.e2e.test.ts` AC-LOC-03.3 (thiếu lý do → 400); `db/demandOverride.db.test.ts` | `db/` chờ chủ dự án chạy SP |
| LOC-03.4 | BR-05a, BR-05b, BR-53, G2a | Test thật: `e2e/demandOverride.e2e.test.ts` AC-LOC-03.4 (mỗi lần sửa hoặc bỏ là dòng mới, dòng cũ không đổi; nhật ký old/new); `unit/demandOverrideSqlContract.test.ts` (3 SP không UPDATE, DELETE); `db/demandOverride.db.test.ts` (3 lần sửa = 3 dòng) | `db/` chờ chủ dự án chạy SP |
| LOC-03.5 | G5 | Test thật: `e2e/demandOverride.e2e.test.ts` AC-LOC-03.5 (FACTORY nhà máy ngoài phạm vi → 403, ADMIN → 403, lịch sử và danh sách cũng 403); `db/demandOverride.db.test.ts` (OnlyUserID) | `db/` chờ chủ dự án chạy SP |

## 4. Kết quả rà (WP3)

| Chỉ tiêu | Kết quả |
|---|---|
| AC có BR hoặc nguồn đặc tả | 95/95: mọi mã BR nêu trong `USER-STORIES.md` đều có thật trong `business-rules.md` (đối chiếu danh sách mã ngày 26/10/2026) |
| AC của story `ĐÃ CÓ` trỏ tới test thật | 51/51 (mục 1; bước 11 thêm 4 AC SUP-07; bước 5 thêm 9 AC, bước 7 thêm 4 AC VIE-01, bước 9 thêm 11 AC ADM-05, SUP-02, SUP-09; `db/` của F03b PASS 26/10/2026; `db/config.db.test.ts` chờ `test:db`) |
| AC chưa code nhưng đã có test domain (một phần hoặc đủ phần hàm thuần) | 12 (mục 2, các dòng có "Domain") |
| AC chưa code, chưa có test | 32 = 11 (mục 2, dòng "—") + 21 (mục 3); trong đó story `PROPOSED`: SUP-10 (3 AC) |
| Domain còn thiếu test (G4) | 6 file còn lại (bước 5 đã thêm test cho `dailySet`, `forecast`, `poReceipt`, `qualityChecks`, `rowIssue`, `transfer` của import; bước 7 thêm `summarizeByLevel`, `buildMatrix`); viết khi tới module tương ứng |
| Cộng | 51 + 12 + 32 = 95 |
| Bước 12 (F04b, 27/10/2026) | 7 AC đã có test thật: AC-LOC-03.1 → .5, AC-POS-02.3, AC-POS-02.4 (các dòng ở mục 2, 3 đã cập nhật tại chỗ); số liệu trên là trước bước 12 (51 → 58 AC đã có test thật). Hai file domain `demand-override/overrideRules.ts`, `position/demandOverride.ts` đã có test đáp án tính tay (`unit/demandOverrideDomain.test.ts`); file mới `position/domain/stockFlags.ts` có `unit/stockFlags.test.ts` |

Chú thích mâu thuẫn đã xử lý:
- `USER-STORIES.md` AC-POS-02.4 ghi giá trị mặc định BR-49 → BR-51 là `PROPOSED`; đã chốt ở Q-021 (mục C), nên đổi thành `CONFIRMED`.
- Q-017 chốt "không đưa tỷ lệ khóa vào Bảng điều khiển": US-VIE-01 đã ghi đúng, bỏ nhãn "câu hỏi mở".
- Số story mỗi actor: PLANNER 10 story (vượt 3 đến 5 của PDF) vì có nhiều chức năng; ghi nhận ngoại lệ ở `USER-STORIES.md` mục V.
