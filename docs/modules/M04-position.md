# M04 — `position`, `demand-override` (F04 Vị thế, nhu cầu sửa tay, dự phóng, đề xuất lịch)

Gói module v1.0 (26/10/2026). **Đã duyệt ngày 26/10/2026 (chủ dự án).** Chưa code (có `domain/` chép từ FE và test domain). Nguồn: đặc tả 5.4. Đây là **module lõi**; M05, M07, M08 dùng lại kết quả của module này.

## 1. Story và AC
POS-01, POS-02 (phần BR-48 đã có, xem M11), LOC-03, VIE-02. AC: `AC-POS-01.1 → .5`, `AC-POS-02.3, .4`, `AC-LOC-03.1 → .5`, `AC-VIE-02.1, .2`. Chia theo E.3: bước 6 (F04a bảng, chi tiết), bước 12 (F04b sửa tay, PO trễ, cờ BR-49 → BR-51), bước 13 (F04c dự phóng 28 ngày, đề xuất lịch).

## 2. Flow
UF-09 (vị thế → chi tiết → sửa nhu cầu), UF-11a (thanh dữ liệu cũ).

## 3. I-P-O (HTTP)
| Chức năng | Input | Processing | Output (HTTP) |
|---|---|---|---|
| Bảng vị thế `PROPOSED` (`GET /position`) | snapshotDate (mặc định mới nhất), factoryId, category, group, level, flag, search, sort, order, page, pageSize | `usp_Position_LoadSnapshot` trả dữ liệu thô; `domain/calculatePosition` tính một lần ở Service (BR-03 → BR-16a, BR-34 → BR-36a); phân trang, sắp xếp **sau khi tính** | 200 + meta, mỗi cặp theo bảng đặc tả 5.4; 404 ngày chốt chưa nạp; 403 nhà máy ngoài phạm vi; 400 |
| Chi tiết cặp `PROPOSED` (`GET /position/detail`) | snapshotDate, factoryId, materialId | Thành phần tính, ngưỡng, dòng PO (FIFO, tuổi), TO đi đường, lệnh khóa, phiếu nhận sau C, dự phóng 28 ngày | 200; 403; 404 |
| Ngày chốt có dữ liệu `PROPOSED` (`GET /position/snapshot-dates`) | — | `usp_Position_ListSnapshotDates` | 200 (mọi người đã đăng nhập) |
| Xem lịch sử nhu cầu sửa tay `PROPOSED` (`GET /demand-overrides`) | factoryId, materialId, month, phân trang | `usp_DemandOverride_List`, `_History` | 200 + meta; 403 |
| Sửa, bỏ nhu cầu tháng `PROPOSED` (`POST /demand-overrides`) | factoryId, materialId, month (tháng của ngày chốt mới nhất hoặc tháng sau), kg ≥ 0 hoặc rỗng (bỏ), reason bắt buộc, ngày áp dụng | BR-05a, BR-05b: mỗi lần là một dòng mới; NM, NL ngừng hoạt động → 400; cờ `DEMAND_OVERRIDE` | 201; 400 (âm, thiếu lý do); 403 (thiếu `demand-override.edit` hoặc ngoài phạm vi); 404 |
| Dự phóng 28 ngày, đề xuất lịch `PROPOSED` (`GET /delivery-plans/suggestions`, thuộc M07) | tuần (Thứ 2), bộ lọc | Dùng chung hàm tính một cặp (G3) | Xem M07 |

## 4. SP và migration
Chưa có: `usp_Position_LoadSnapshot` (nhiều tập kết quả: SOH, khóa, Movement, dự báo, sửa tay, PO, TO, phiếu nhận, kế hoạch, NCC), `usp_Position_ListSnapshotDates`, `usp_DemandOverride_List`, `usp_DemandOverride_History`, `usp_DemandOverride_Create`. SP **chỉ trả dữ liệu thô** (không `/ 30`, không `ISNULL(LeadTimeDays, 7)`, G3). Kiểm execution plan cho `usp_Position_LoadSnapshot` (đọc nhiều bảng, đo trước khi thêm chỉ mục; chạy SQL cần chủ dự án duyệt). Migration: không đổi schema; `fact_Demand_Override` chỉ thêm dòng (G2a).

## 5. Quyền và phạm vi nhà máy
`position.view` (4 vai trò; FACTORY chỉ nhà máy gán); `demand-override.edit` (PLANNER, FACTORY nhà máy gán) sau bước 5a. Phạm vi lạ → từ chối (G5).

## 6. Danh sách (GV-08)
Bảng vị thế: lọc nhà máy, Category, Nhóm, mức, cờ; tìm mã, tên NL; sắp xếp DOI, mức...; phân trang Tất cả/50/20/10 (tại tầng ứng dụng sau khi tính, vì mức, DOI là kết quả của domain). Lịch sử nhu cầu sửa tay.

## 7. Audit
Sửa, bỏ nhu cầu tháng: giá trị cũ và mới ở `Detail` (JSON, ≤ 1000 ký tự; Q7). Xem không ghi.

## 8. Swagger
Các đường dẫn ở mục 3 (dự kiến). Gói phản hồi `{ success, message, data, meta }`.

## 9. Test phải có
Domain (đã có): `positionExpected` (đáp án 72 cặp), `positionDomain`, `projectStock`, `poAge`, `poPendingDomain`, `movementDomain`, `onHandDomain`. Thiếu: `demandOverride` (13 file domain chưa có test), cờ BR-49 → BR-51 (đáp án tính tay, G4). API: không token 401, FACTORY ngoài phạm vi 403, ngày chưa nạp 404. CSDL: SP trả cột đúng, `fact_Demand_Override` chỉ thêm dòng. Nhất quán: tổng ô mức = số dòng bảng vị thế (AC-VIE-01.3). Test chứa mã AC (D4).

## 10. Phụ thuộc
`import` (dữ liệu ngày chốt), `master-data` (danh mục, ngưỡng, cặp theo dõi), `demand-override` import `position` và `import` (đo ở README mục 3). Dữ liệu từ `blocks`, `delivery-plan` (qua SP). Được dùng bởi M05, M07, M08.
