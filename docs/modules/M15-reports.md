# M15 — `reports` (F10 Báo cáo)

Gói module v1.0 (20/11/2026) · **Trạng thái: `CONFIRMED`, chủ dự án duyệt 20/11/2026 ("Duyệt theo đề xuất", qua phiên điều phối)**, gồm US-RPT-00 → 05, BR-74 → BR-80, Q-124 → Q-129 theo đề xuất; chưa có code, SP, migration. Chủ dự án yêu cầu và chốt hướng ngày 20/11/2026: nhóm "Báo cáo" trên thanh bên, một trang `/reports` có tab cho từng báo cáo; mã quyền mới `report.view` (ADMIN, PLANNER, VIEWER, FACTORY; phạm vi `ASSIGNED` áp ở server); biểu đồ Recharts; làm đủ 5 báo cáo trước đóng băng code 27/11/2026, xếp ưu tiên để cắt được nếu trễ; không xuất Excel, không gửi email, không lịch tự động, không JRP, không gom chuyến (G6). Chức năng bổ sung ngoài đặc tả 1.3 (đặc tả mục 10, ghi chú 20/11/2026). **Sửa 25/11/2026 (Q-131, chủ dự án duyệt "Duyệt, giao làm"):** R4 làm lại theo bản xem thử: so các lần nạp xuyên tháng (BR-79, AC-RPT-04.1 → .7 thay bản 20/11), bỏ `GET /reports/forecast-changes/months` và `usp_Report_ForecastMonths`, thêm `usp_Report_ForecastVersions`; tab "Biến động dự báo" lên đầu trang Báo cáo (AC-RPT-00.1).

Năm báo cáo (tab), theo thứ tự hiện trên trang:

| Mã | Tab | Câu hỏi trả lời | Nguồn dữ liệu (chỉ đọc) |
|---|---|---|---|
| R1 | Lịch nhập | Mỗi nhà máy nhận bao nhiêu, từ đâu, ngày, tuần hay tháng nào | `fact_Delivery_Plan`, `fact_PO_Receipt`, `fact_Internal_Transfer`, `fact_Transfer_Request`, tổng `fact_PO_Pending` bản C |
| R2 | Nhập theo NCC | NCC nào đã giao bao nhiêu theo tuần, tháng | `fact_PO_Receipt` |
| R3 | Tiêu hao | Sản xuất dùng bao nhiêu, so với dự báo tháng | `fact_Inventory_Movement` (Wip Issue MTD), `fact_Demand_Forecast`, `cfg_Forecast_Selection` |
| R4 | Biến động dự báo | Các lần nạp Forecast khác nhau (xuyên tháng) cho cùng nguyên liệu, nhà máy thay đổi bao nhiêu, kiểu sheet PV_COMPARE (làm lại 25/11/2026, Q-131) | `fact_Demand_Forecast` |
| R5 | Theo dõi PO | PO còn lại theo NCC, tuổi, PO trễ, phần chưa có lịch, xu hướng | `fact_PO_Pending`, `fact_Delivery_Plan`, `cfg_System` |

## 1. Story và AC
US-RPT-00 (khung trang, quyền, phần dùng chung), US-RPT-01 → US-RPT-05 (R1 → R5). AC: `AC-RPT-00.1 → .11`, `AC-RPT-01.1 → .10`, `AC-RPT-02.1 → .6`, `AC-RPT-03.1 → .8`, `AC-RPT-04.1 → .7`, `AC-RPT-05.1 → .8` (`docs/chuyen-giao/USER-STORIES.md` phân hệ 5). AC-RPT-04.x làm lại 25/11/2026 (Q-131). Quy tắc: BR-74 → BR-80 (`docs/domain/business-rules.md` mục 8); dùng lại BR-15a, BR-19a, BR-19b, BR-19c, BR-20, BR-26d, BR-37, BR-45, BR-55, BR-56, BR-69. Câu hỏi: Q-124 → Q-129, Q-131 (`docs/open-questions.md`).

## 2. Flow
UF-20 (`docs/flows/USER-FLOWS.md` mục 15): luồng chỉ đọc, năm tab dùng chung. R1 nối sang UF-03 (Kế hoạch giao) khi bấm dòng NCC.

## 3. I-P-O (HTTP)
Tham số chung (DTO + class-validator, GV-05): `from`, `to` (`YYYY-MM-DD`), `granularity` (`day` | `week` | `month`), `factoryId`, `materialId`, `search`, `page`, `pageSize` (`all` | 50 | 20 | 10), `sort`, `order`. Phản hồi theo gói chung (GV-07): `data = { snapshotDate, range, chart, rows, … }`, `meta = { page, pageSize, totalItems, totalPages }`. Khối `chart` gồm `periods` (khóa, nhãn, cờ "kỳ không trọn"), `series` (khóa, nhãn), `points`, `summary` (kỳ có giá trị lớn nhất, giá trị đó, tổng) và tính trên **toàn bộ** dòng sau lọc, không theo trang (AC-RPT-00.5). Mọi đường dẫn có Guard `report.view` và kiểm phạm vi nhà máy (BR-75).

| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| R1 Lịch nhập (`GET /reports/inbound-schedule`) | chung + `supplierId`, `sourceType` (`SUPPLIER` \| `INTERNAL`); mặc định 4 tuần từ Thứ 2 của tuần chứa C, kỳ tuần | Kiểm khoảng (BR-74), phạm vi (BR-75); `usp_Report_InboundSchedule` trả dòng thô; `usp_Config_Get` lấy `TransferLeadDays`; domain `inboundSchedule.ts` đặt ngày dự kiến, gom kỳ, tính chênh, tổng (BR-76); service sắp xếp, cắt trang | 200 `{ snapshotDate, poRemainingKg, chart, rows }`; 400 (khoảng, kiểu kỳ, tham số lạ); 401; 403 (thiếu quyền, nhà máy ngoài phạm vi) |
| R2 Nhập theo NCC (`GET /reports/supplier-receipts`) | chung + `supplierId`; mặc định 8 tuần kết thúc ở C, kỳ tuần | `usp_Report_SupplierReceipts` trả từng phiếu nhận trong khoảng; domain gom kỳ, đếm phiếu, nhóm "Khác" (BR-77) | 200 `{ chart, rows }`; 400; 401; 403 |
| R3 Tiêu hao (`GET /reports/material-consumption`) | chung + `category`, `materialGroup`; mặc định từ ngày 1 của tháng trước đến C, kỳ tuần | `usp_Report_MaterialConsumption` trả Movement MTD trong khoảng kèm ngày chốt liền trước `from` cùng tháng, dòng dự báo và lựa chọn file chốt của các tháng liên quan; domain tách ngày bằng `dailyMovement` (BR-15a), chọn dự báo bằng `forecastSelection` (BR-55), gom kỳ, tính % (BR-78) | 200 `{ snapshotDate, chart, rows }`; 400; 401; 403 |
| R4 Biến động dự báo (`GET /reports/forecast-changes`; làm lại 25/11/2026, Q-131) | `versions` (các ngày nạp, cách nhau dấu phẩy; bỏ trống = 6 lần gần nhất, tối thiểu 2), `newVersion`, `oldVersion`, `factoryId`, `materialGroup`, `category`, `materialId`, `changedOnly`, `decreasedOnly`, `search`, `sort` (cột cố định hoặc `date:YYYY-MM-DD`), phân trang; không còn `periodMonth` | `usp_Report_ForecastVersions` trả các lần nạp kèm tháng sớm nhất; `usp_Report_ForecastChanges` trả dòng thô của các lần nạp được chọn; domain `forecastChanges.ts` chọn lần nạp và cặp so sánh, gom (nhà máy, nguyên liệu) × lần nạp, chênh, %, "Mới", tổng, lọc, sắp xếp (BR-79) | 200 `{ versions, selected, compare, total, rows }`; 400 (ngày lạ, dưới 2 lần nạp, bản mới không sau bản trước, tham số lạ); 401; 403 |
| R5 Chi tiết PO (`GET /reports/po-tracking`) | `snapshotDate` (mặc định C), `trendFrom`, `trendTo` (mặc định 30 ngày đến S), `factoryId`, `supplierId`, `materialId`, `onlyLate`, `onlyUnscheduled`, `search`, phân trang | `usp_Report_PoTracking` trả dòng PO Pending bản S, tổng kế hoạch sau S theo (PO, nhà máy, NL), tổng còn lại theo (ngày chốt, NCC) trong khoảng xu hướng; `usp_Config_Get` lấy `PoLateMonths`, `PoAgeReference`; domain `poTracking.ts` gom PO, gọi `poAge` (BR-19c), tính chưa có lịch (BR-80), nhóm "Khác" (BR-77); "hôm nay" từ `today.ts` (G9) | 200 `{ snapshotDate, refDate, chart, rows }`; 400; 401; 403; 404 khi `snapshotDate` không có bản PO Pending |
| R5 Tóm tắt NCC (`GET /reports/po-tracking/suppliers`) | như trên trừ khoảng xu hướng | Cùng SP và domain, trả bảng tóm tắt theo NCC (BR-80) | 200 `{ snapshotDate, rows }`; 400; 401; 403; 404 |

Không có API ghi. Danh mục cho ô lọc dùng tra cứu chung đã có (`GET /factories`, `/materials`, `/suppliers`, A5) và `GET /position/snapshot-dates` (ngày chốt). Lỗi theo gói `{ code, message, details }`, không thêm mã lỗi HTTP mới.

## 4. SP và migration
**Migration 011** (`database/migrations/011_report_permission.sql`, bước B1; chủ dự án duyệt và chạy): chỉ thêm 4 dòng `sys_Role_Permission` cho `report.view` (ADMIN, PLANNER, FACTORY, VIEWER), chạy lại được (`IF NOT EXISTS`). **Không thêm bảng, cột, ràng buộc, chỉ mục**; seed `02_sys_Role.sql` thêm 4 dòng (77 → 81). G2 (`baseline.json`) không đổi.

**SP mới** (mỗi SP một file trong `database/procedures/report/`, có `BEGIN TRY … BEGIN CATCH … THROW`, chỉ đọc nên không mở transaction, chỉ `THROW 504xx` (G7), không công thức nghiệp vụ (G3), ngày truyền từ app (G9), phạm vi bằng `@OnlyUserID` như `usp_Transfer_List`, tìm kiếm thoát ký tự `%`, `_`, `[` như `usp_TransferRequest_List`):

| SP | Tham số chính | Tập kết quả (dữ liệu thô) |
|---|---|---|
| `dbo.usp_Report_InboundSchedule` | `@From`, `@To`, `@FactoryID`, `@MaterialID`, `@SupplierID`, `@SourceType`, `@Search`, `@OnlyUserID` | (1) ngày chốt mới nhất C; (2) kế hoạch giao theo (ngày, nhà máy, NCC), tổng `PlannedQtyKg`; (3) phiếu nhận theo (ngày, nhà máy, NCC), tổng `ReceivedQtyKg`, ngày ≤ C; (4) dòng TO bản mới nhất liên quan nhà máy trong phạm vi: đã nhận trong khoảng, đã xuất trong khoảng, đã xuất chưa nhận (mọi ngày), Created có ngày xuất dự kiến (nối `fact_Transfer_Request.MatchedTransferNumber`); (5) đề nghị SENT (mọi ngày cần); (6) tổng `RemainingQtyKg` bản PO Pending ngày C theo nhà máy |
| `dbo.usp_Report_SupplierReceipts` | `@From`, `@To`, `@FactoryID`, `@MaterialID`, `@SupplierID`, `@Search`, `@OnlyUserID` | (1) từng phiếu nhận trong khoảng: ngày, số phiếu, NCC, nhà máy, NL, kg |
| `dbo.usp_Report_MaterialConsumption` | `@From`, `@To`, `@FactoryID`, `@MaterialID`, `@Category`, `@MaterialGroup`, `@Search`, `@OnlyUserID` | (1) ngày chốt mới nhất C; (2) dòng Movement (ngày chốt, nhà máy, NL, `WipIssueQtyKg`) từ ngày chốt liền trước `@From` cùng tháng đến `@To`; (3) dòng dự báo của các tháng có trong khoảng; (4) dòng `cfg_Forecast_Selection` của các tháng đó |
| `dbo.usp_Report_ForecastVersions` (thay `usp_Report_ForecastMonths`, 25/11/2026) | `@OnlyUserID` | (1) `VersionDate`, `PeriodMonth` = tháng sớm nhất trong lần nạp, mới nhất trước |
| `dbo.usp_Report_ForecastChanges` | `@VersionDates` (các ngày YYYY-MM-DD cách nhau dấu phẩy, tách bằng `STRING_SPLIT`), `@FactoryID`, `@MaterialGroup`, `@Category`, `@MaterialID`, `@Search`, `@OnlyUserID` | (1) mọi dòng dự báo của các lần nạp được chọn: mỗi (lần nạp, nhà máy, nguyên liệu) một dòng, chỉ tháng sớm nhất của nhà máy trong lần nạp (xác định trước khi lọc nguyên liệu), kèm Nhóm và Loại. Bỏ ngày chốt C, lựa chọn file chốt và tập "phiên bản có file" của bản 20/11 |
| `dbo.usp_Report_PoTracking` | `@SnapshotDate` (NULL = mới nhất), `@TrendFrom`, `@TrendTo`, `@FactoryID`, `@SupplierID`, `@MaterialID`, `@Search`, `@OnlyUserID` | (1) ngày chốt S dùng (không có bản → `THROW 50404`); (2) dòng PO Pending bản S; (3) tổng kế hoạch giao `PlanDate` > S theo (`PONumber`, nhà máy, NL); (4) tổng `RemainingQtyKg` theo (ngày chốt, NCC) trong khoảng xu hướng |

Cộng thô theo ngày (SUM cùng ngày, cùng khóa) được phép trong SP vì không phải công thức nghiệp vụ; mọi phép trừ, chia, đặt ngày dự kiến, gom tuần, tháng ở domain (G3). Lọc, tìm ở SP; sắp xếp và phân trang dòng đã gom ở service (Q-124). Mỗi SP mới kèm kiểm execution plan trên dữ liệu demo (`.agent/rules.md` mục Cách làm; chủ dự án chạy); chỉ mục hiện có `IX_POR_FacMat`, `IX_Plan_FacMat`, `IX_Mov_FacMat`, `IX_POP_FacMat`, `IX_Forecast_FacMat`, `IX_TO_To`, `IX_TO_From` đủ cho bộ lọc theo nhà máy; không thêm chỉ mục khi chưa có số đo.

## 5. Quyền và phạm vi nhà máy
Mã mới `report.view` (ADMIN, PLANNER, FACTORY, VIEWER; chủ dự án chốt 20/11/2026), một nhóm mới "Báo cáo" trong `PERMISSION_GROUPS`. Ghi ở `docs/domain/roles-permissions.md` mục 5 tới khi bước B1 chuyển lên bảng mục 2 (test `permissionMatrix.test.ts` bắt bảng mục 2 khớp code). Phạm vi theo BR-75: `ALL` mọi nhà máy; `ASSIGNED` chỉ nhà máy gán, `factoryId` ngoài phạm vi → 403, không có nhà máy → 403. Không có mã ghi, không có mã xuất (G6).

## 6. Danh sách (GV-08)
Mỗi tab một bảng (R5 hai bảng) dùng `client/src/ui/DataTable.tsx`: phân trang Tất cả / 50 / 20 / 10 (mặc định 50), sắp xếp mọi cột, bộ lọc riêng, ô tìm (AC-RPT-00.5). Sắp xếp và phân trang thực hiện ở service sau domain, vì dòng (kỳ, …) chỉ có sau khi gom (Q-124). Biểu đồ lấy khối `chart` của toàn bộ dòng sau lọc nên đổi trang không đổi biểu đồ. Danh sách lần nạp của R4 (các ô chọn ngày nạp, bản mới, bản trước) và ô chọn ngày chốt không phân trang (ô chọn, không phải bảng quản lý).

| Tab | Lọc | Tìm | Sắp xếp mặc định |
|---|---|---|---|
| R1 | khoảng, kỳ, nhà máy, loại nguồn, NCC, NL | mã, tên nguồn (NCC hoặc nhà máy bên kia) | kỳ ↑, nhà máy, nguồn |
| R2 | khoảng, kỳ, nhà máy, NL, NCC | mã, tên NCC và NL | kỳ ↑, kg ↓ |
| R3 | khoảng, kỳ, nhà máy, NL, Category, Nhóm | mã, tên NL | kỳ ↑, nhà máy, NL |
| R4 | ngày nạp hiển thị, bản mới, bản trước, nhà máy, nhóm, loại, NL, chỉ dòng có thay đổi, chỉ dòng giảm | mã, tên NL | nhà máy, mã NL (cột: mọi cột kể cả từng ngày nạp, Biến động, So sánh, Chênh) |
| R5 chi tiết | ngày chốt, nhà máy, NCC, NL, chỉ PO trễ, chỉ chưa có lịch > 0 | số PO, mã, tên NCC và NL | ngày tạo ↑ (PO cũ trước) |
| R5 tóm tắt NCC | ngày chốt, nhà máy | mã, tên NCC | còn lại ↓ |

## 7. Audit
Không ghi nhật ký: module chỉ đọc (như xem ở M14). Log truy cập HTTP chung (GV-10) vẫn ghi mỗi request.

## 8. Swagger
Bảy đường dẫn `GET` ở mục 3, có Bearer, `x-permission: report.view`, mô tả 400, 401, 403 (R5 thêm 404), ví dụ phản hồi có khối `chart`.

## 9. Test phải có
- **Domain (G4, đáp án tính tay trong AC):** `reportPeriod` (tuần Thứ 2 → Chủ nhật, tháng, kỳ không trọn, giới hạn 92 / 366 ngày); `inboundSchedule` (AC-RPT-01.2, .3, .5, .6); `topSeries` (AC-RPT-02.3); gom R2 (AC-RPT-02.2); tiêu hao R3 (AC-RPT-03.2 → .5, gồm ngày đầu khoảng và cờ gộp); `forecastChanges` (AC-RPT-04.2 → .5: chọn lần nạp, so sánh, "Mới", tổng, lọc, sắp xếp); `poTracking` (AC-RPT-05.2 → .5). Hàm đã có (`dailyMovement`, `forecastSelection`, `poAge`) dùng lại, không chép.
- **API e2e:** tên ca chứa `AC-RPT-0n.m`; mỗi đường dẫn đủ 200, 400 (khoảng sai), 401, 403 (thiếu quyền, nhà máy ngoài phạm vi, `ASSIGNED` không có nhà máy); R5 thêm 404; phân trang `all`, 50, 20, 10, sắp xếp, tìm; khối `chart` không đổi khi đổi trang.
- **SQL tĩnh:** SP `usp_Report_*` có TRY/CATCH, chỉ `THROW 504xx`, không `/ 30`, `* 30`, `ISNULL(LeadTimeDays, 7)`, không phép trừ giữa hai ngày chốt (G3); không gọi `GETDATE`, `SYSDATETIME` (G9).
- **CSDL (`test:db`, chủ dự án duyệt lệnh chạy; chỉ đọc nên không cần hoàn tác):** mỗi SP trả đúng số tập, đúng cột; lọc `@OnlyUserID`; ngày chốt liền trước của R3; PO Pending bản S của R5.
- **Quyền:** `permissionMatrix.test.ts` cập nhật 36 mã, 81 dòng seed; `uiShellMenu.test.ts` có nhóm "Báo cáo".
- **Giao diện:** test quét mã nguồn (không mã màu ngoài `brand.css`, không phép tính số liệu trong `client/src/reports/`, Recharts chỉ import trong `client/src/reports/charts/`); đo trình duyệt ở 375, 768, 1536 px, VI và EN, sáng và tối (không cuộn ngang trang, biểu đồ có `role="img"` và `aria-label`); kiểm build: Recharts chỉ ở phần tải của trang Báo cáo (AC-RPT-00.11).

## 10. Phụ thuộc
`auth` (Guard, phạm vi), `position` (export `dailyMovement`, `forecastSelection`, `poAge` từ `domain/`; chỉ import `domain/`, đúng quy tắc README mục 3), `master-data` (`usp_Config_Get`: `TransferLeadDays`, `PoLateMonths`, `PoAgeReference`). Phụ thuộc dữ liệu (qua SP, không import mã): `import`, `delivery-plan`, `transfer`, `transfer-request`. Không module nào import `reports`, giữ DAG không vòng.

**Sẵn sàng code: ĐẠT về tài liệu** (chủ dự án duyệt US-RPT-00 → 05, BR-74 → BR-80, gói này và Q-124 → Q-129 ngày 20/11/2026, "Duyệt theo đề xuất"; không còn câu hỏi chặn, kể cả R4 vì Q-125 đã chốt ngoại lệ). Còn lại: giảng viên duyệt dòng Recharts (`DANH-SACH-CONG-NGHE-XIN-DUYET.md` dòng 23, không chặn: có rollback); chủ dự án chạy migration 011 trước khi merge bước B1 (mã quyền phải có trong CSDL), và chạy từng SP `usp_Report_*` trước PR API của báo cáo đó.

### 10.1. Thứ tự làm, chia bước giao phiên con

Ưu tiên cắt khi trễ (cắt từ cuối): **R1 → R2 → R5 → R3 → R4**. Lý do: R1 là yêu cầu chính của chủ dự án; R2 đơn giản, dùng chung khung gom kỳ; R5 dùng lại gần hết domain BR-19c; R3 phức tạp hơn vì tách MTD và chọn dự báo; R4 là ngoại lệ non-goal (Q-125, đã chốt) nên đứng cuối.

| Bước | Nội dung | Phụ thuộc | PR | Ước lượng |
|---|---|---|---|---|
| B1 | Mã `report.view` (code, giao diện, seed, đáp án, migration 011, bảng mục 2), nhóm thanh bên, trang `/reports` có khung tab (chỉ hiện tab đã có), `React.lazy`; cài `recharts@3.10.1` + `react-is`; thành phần bọc `client/src/reports/charts/` (cột chồng, đường, chú giải, `aria-label`, màu từ biến vai trò mới `--chart-1 … --chart-9` trong `brand.css`, Q-126); domain chung `reportPeriod.ts`, `topSeries.ts` kèm test; khung module server `reports` (module, DTO chung, kiểm khoảng, phạm vi) | Duyệt gói này; migration 011 | 1 PR (`feat/b30-bao-cao-khung`) | 0,5 ngày |
| B2 | R1: SP `usp_Report_InboundSchedule` + `test:db` → API + domain `inboundSchedule.ts` → tab "Lịch nhập" | B1 | 2 PR: SP (chủ dự án chạy SQL), rồi API + giao diện | 1 ngày |
| B3 | R2: `usp_Report_SupplierReceipts` → API → tab "Nhập theo NCC" | B1 | 2 PR | 0,5 ngày |
| B4 | R5: `usp_Report_PoTracking` → hai API → tab "Theo dõi PO" | B1 | 2 PR | 0,75 ngày |
| B5 | R3: `usp_Report_MaterialConsumption` → API → tab "Tiêu hao" | B1 | 2 PR | 1 ngày |
| B6 | R4 (làm lại 25/11/2026, Q-131): `usp_Report_ForecastVersions`, `usp_Report_ForecastChanges` → API → tab "Biến động dự báo" | B1 (Q-125 đã chốt) | 2 PR | 0,5 ngày |

Tổng khoảng 4,25 ngày công trên 7 ngày lịch (21/11 → 27/11/2026). B2 → B6 độc lập sau B1 (file riêng: SP, domain, controller, service, thành phần tab, file chữ `client/src/i18n/messages/reports<Tên>.ts`); chỗ chung chỉ là một dòng đăng ký ở `reports.module.ts` và danh sách tab, nên chạy **hai luồng song song** (B2 → B4 → B6 và B3 → B5), merge lần lượt. Một báo cáo bị cắt thì không merge PR của nó, tab không hiện; không để tab rỗng hay API trả 501.

### 10.2. Rủi ro hạn 27/11/2026

| Rủi ro | Ảnh hưởng | Cách giảm |
|---|---|---|
| Chủ dự án phải duyệt và chạy SQL cho 6 SP, 1 migration | Chờ, dồn việc cuối tuần | Gom SP của hai báo cáo cùng luồng vào một lần chạy; SP chỉ đọc, `test:db` không ghi |
| Recharts chưa được giảng viên duyệt | Phải gỡ biểu đồ | Thành phần bọc một chỗ; bảng là nguồn chính (rollback ở danh sách công nghệ dòng 23) |
| Kích thước gói tăng | Trang đầu tải chậm | `React.lazy` cho trang Báo cáo, đo ở AC-RPT-00.11 |
| Bảng màu biểu đồ đụng quy tắc ba màu thương hiệu (Q-060) | Phải đổi màu cuối giờ | Q-126 đã chốt; màu chỉ ở `brand.css`, chủ dự án duyệt ảnh ở B1 |
| R3 tách MTD sai ở biên tháng, ngày đầu khoảng | Số tiêu hao sai | Dùng lại `dailyMovement` đã có test; AC-RPT-03.2 → .4 có đáp án |
| R4 là ngoại lệ non-goal | Giảng viên có thể hỏi | Q-125 đã chốt, ghi chú ở đặc tả 2.3; R4 xếp cuối nên cắt được |
| Dữ liệu demo ngắn (Movement, phiếu nhận, PO 19/10 → 18/11/2026; kế hoạch giao 09/11/2026 → 02/01/2027; Forecast 4 tháng, 12 phiên bản; 69 TO; chỉ 5 đề nghị điều chuyển, không có SENT) | Biểu đồ demo thưa, R1 không có dòng đề nghị SENT | Mặc định khoảng vừa với dữ liệu demo; test domain dùng số liệu mẫu trong AC, không dựa dữ liệu demo |
